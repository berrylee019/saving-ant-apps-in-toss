import { dateKey, diffDays } from "../lib/date";
import { makeId } from "../lib/format";
import type {
  ActiveChallenge,
  AppState,
  CategoryId,
  ChallengeTemplate,
  CompletedChallenge,
  Difficulty,
  PointEntry,
} from "./types";
import { MAX_CHALLENGE_DAYS, MIN_CHALLENGE_DAYS, POINTS_PER_DAY } from "./types";

/** 도전 기간에 쓸 수 있는 값인지 (1~30일 정수) */
export function isValidDays(days: number): boolean {
  return Number.isInteger(days) && days >= MIN_CHALLENGE_DAYS && days <= MAX_CHALLENGE_DAYS;
}

/** 기간 동안 아끼려는 금액(원) */
export function expectedSavings(dailyAmount: number, days: number): number {
  if (!isValidDays(days)) return 0;
  return Math.max(0, Math.round(dailyAmount)) * days;
}

/** 완료하면 받는 개미 포인트 (기간 전체를 성공했을 때의 최대치) */
export function rewardPoints(difficulty: Difficulty, days: number): number {
  if (!isValidDays(days)) return 0;
  return POINTS_PER_DAY[difficulty] * days;
}

/** 지금까지 성공 체크한 날만큼 받을 포인트 */
export function earnedPoints(challenge: ActiveChallenge): number {
  const checked = Math.min(challenge.checkedDates.length, challenge.days);
  return POINTS_PER_DAY[challenge.difficulty] * checked;
}

export interface ChallengeSpec {
  templateId: string;
  title: string;
  emoji: string;
  categoryId: CategoryId;
  difficulty: Difficulty;
  dailyAmount: number;
  days: number;
}

export function specFromTemplate(template: ChallengeTemplate, days: number): ChallengeSpec {
  return {
    templateId: template.id,
    title: template.title,
    emoji: template.emoji,
    categoryId: template.categoryId,
    difficulty: template.difficulty,
    dailyAmount: template.dailyAmount,
    days,
  };
}

export type StartResult =
  | { ok: true; state: AppState; challenge: ActiveChallenge }
  | { ok: false; reason: "active-exists" | "invalid-days" | "invalid-amount" | "empty-title" };

/** 챌린지를 시작해요. 이미 진행 중인 챌린지가 있으면 시작할 수 없어요 */
export function startChallenge(state: AppState, spec: ChallengeSpec, now: Date): StartResult {
  if (state.activeChallenge) return { ok: false, reason: "active-exists" };
  if (!isValidDays(spec.days)) return { ok: false, reason: "invalid-days" };
  if (!Number.isFinite(spec.dailyAmount) || spec.dailyAmount < 0) return { ok: false, reason: "invalid-amount" };
  const title = spec.title.trim().slice(0, 24);
  if (!title) return { ok: false, reason: "empty-title" };

  const challenge: ActiveChallenge = {
    id: makeId("ch"),
    templateId: spec.templateId,
    title,
    emoji: spec.emoji || "🎯",
    categoryId: spec.categoryId,
    difficulty: spec.difficulty,
    days: spec.days,
    dailyAmount: Math.round(spec.dailyAmount),
    startDate: dateKey(now),
    checkedDates: [],
  };
  return { ok: true, state: { ...state, activeChallenge: challenge }, challenge };
}

/** 오늘 성공 체크 (이미 했으면 그대로) */
export function checkIn(challenge: ActiveChallenge, now: Date): ActiveChallenge {
  const today = dateKey(now);
  if (challenge.checkedDates.includes(today)) return challenge;
  const checkedDates = [...challenge.checkedDates, today].sort();
  return { ...challenge, checkedDates };
}

export function checkInActive(state: AppState, now: Date): AppState {
  if (!state.activeChallenge) return state;
  const next = checkIn(state.activeChallenge, now);
  if (next === state.activeChallenge) return state;
  return { ...state, activeChallenge: next };
}

export interface ChallengeProgress {
  /** 몇 일차인지 (1부터, 기간을 넘으면 마지막 날로 고정) */
  dayNo: number;
  days: number;
  /** 성공 체크한 날 수 */
  checked: number;
  /** 0 ~ 100 */
  percent: number;
  isTodayChecked: boolean;
  /** 기간이 지났는지 (마지막 날 다음 날부터 true) */
  periodEnded: boolean;
  /** 지금 완료하면 받을 포인트 (성공한 날만큼) */
  earnedPoints: number;
  /** 완료할 수 있는지: 기간이 끝났거나 모든 날을 성공 체크했을 때 */
  canComplete: boolean;
  /** 남은 성공 체크 수 */
  remainingChecks: number;
}

export function challengeProgress(challenge: ActiveChallenge, now: Date): ChallengeProgress {
  const today = dateKey(now);
  const elapsed = diffDays(challenge.startDate, today) + 1;
  const dayNo = Math.max(1, Math.min(challenge.days, elapsed));
  const checked = Math.min(challenge.checkedDates.length, challenge.days);
  // 마지막 날까지는 체크할 수 있고, 그 다음 날부터 기간이 끝난 것으로 봐요.
  const periodEnded = elapsed > challenge.days;
  return {
    dayNo,
    days: challenge.days,
    checked,
    percent: Math.round((checked / challenge.days) * 100),
    isTodayChecked: challenge.checkedDates.includes(today),
    periodEnded,
    earnedPoints: earnedPoints(challenge),
    canComplete: periodEnded || checked >= challenge.days,
    remainingChecks: Math.max(0, challenge.days - checked),
  };
}

/** 오늘 체크할 수 있는 상태인지 (기간이 끝난 뒤에는 체크하지 않아요) */
export function canCheckInToday(challenge: ActiveChallenge, now: Date): boolean {
  const progress = challengeProgress(challenge, now);
  if (progress.isTodayChecked) return false;
  return !progress.periodEnded;
}
export type CompleteResult =
  | { ok: true; state: AppState; completed: CompletedChallenge; entry: PointEntry | null }
  | { ok: false; reason: "no-active" | "not-finished" };

/** 챌린지 완료 → 완료 기록을 남기고, 성공한 날만큼 개미 포인트를 적립해요 */
export function completeChallenge(state: AppState, now: Date): CompleteResult {
  const active = state.activeChallenge;
  if (!active) return { ok: false, reason: "no-active" };
  const progress = challengeProgress(active, now);
  if (!progress.canComplete) return { ok: false, reason: "not-finished" };

  const points = progress.earnedPoints;
  const completed: CompletedChallenge = {
    id: makeId("done"),
    title: active.title,
    emoji: active.emoji,
    days: active.days,
    checkedDays: progress.checked,
    points,
    expectedSaved: expectedSavings(active.dailyAmount, active.days),
    completedAt: now.getTime(),
  };
  const entry: PointEntry | null =
    points > 0
      ? {
          id: makeId("pt"),
          at: now.getTime(),
          amount: points,
          reason: `${active.emoji} ${active.title} ${active.days}일 완료`,
        }
      : null;
  return {
    ok: true,
    state: {
      ...state,
      activeChallenge: null,
      completedChallenges: [completed, ...state.completedChallenges],
      pointEntries: entry ? [entry, ...state.pointEntries] : state.pointEntries,
    },
    completed,
    entry,
  };
}

/** 진행 중인 챌린지를 그만둬요 (포인트 지급 없음) */
export function abandonChallenge(state: AppState): AppState {
  if (!state.activeChallenge) return state;
  return { ...state, activeChallenge: null };
}

export { dateKey, diffDays };
