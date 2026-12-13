import { dateKey } from "../lib/date";
import { longestStreak, monthlySaved, totalSaved } from "./savings";
import type { AppState } from "./types";

export interface Grade {
  id: "egg" | "worker" | "diligent" | "queen";
  name: string;
  emoji: string;
  /** 이 등급이 되는 최소 포인트 */
  min: number;
}

export const GRADES: Grade[] = [
  { id: "egg", name: "알개미", emoji: "🥚", min: 0 },
  { id: "worker", name: "일개미", emoji: "🐜", min: 500 },
  { id: "diligent", name: "부지런한 개미", emoji: "🐜", min: 1_500 },
  { id: "queen", name: "저축왕 여왕개미", emoji: "👑", min: 3_000 },
];

export function totalPoints(state: AppState): number {
  return state.pointEntries.reduce((sum, entry) => sum + entry.amount, 0);
}

export function gradeFor(points: number): Grade {
  let grade = GRADES[0];
  for (const candidate of GRADES) {
    if (points >= candidate.min) grade = candidate;
  }
  return grade;
}

export interface GradeProgress {
  current: Grade;
  next: Grade | null;
  /** 다음 등급까지 남은 포인트 */
  toNext: number;
  /** 이번 등급 구간에서의 진행률 0~100 */
  percent: number;
}

export function gradeProgress(points: number): GradeProgress {
  const safe = Math.max(0, Math.round(points));
  const current = gradeFor(safe);
  const next = GRADES.find((g) => g.min > current.min) ?? null;
  if (!next) {
    return { current, next: null, toNext: 0, percent: 100 };
  }
  const span = next.min - current.min;
  const gained = safe - current.min;
  return {
    current,
    next,
    toNext: Math.max(0, next.min - safe),
    percent: span > 0 ? Math.round((gained / span) * 100) : 0,
  };
}

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  description: string;
  unlocked: boolean;
  /** 진행 상황이 있는 배지는 현재/목표를 함께 보여 줘요 */
  progress?: { current: number; target: number };
}

/** 모든 배지는 저장된 기록에서 계산해요 (따로 지급·수령하지 않아요) */
export function computeBadges(state: AppState, now: Date): Badge[] {
  const month = dateKey(now).slice(0, 7);
  const savedAll = totalSaved(state.records);
  const savedMonth = monthlySaved(state.records, month);
  const streak = longestStreak(state.records);
  const completed = state.completedChallenges.length;
  const points = totalPoints(state);
  const recordCount = state.records.length;

  const make = (
    id: string,
    emoji: string,
    title: string,
    description: string,
    current: number,
    target: number,
  ): Badge => ({
    id,
    emoji,
    title,
    description,
    unlocked: current >= target,
    progress: { current: Math.min(current, target), target },
  });

  return [
    make("first-record", "🌱", "첫 티끌", "절약 기록을 처음 남겼어요", recordCount, 1),
    make("records-30", "📒", "기록 부지런", "절약 기록 30건", recordCount, 30),
    make("saved-10k", "💧", "만 원 모으기", "누적 절약 10,000원", savedAll, 10_000),
    make("saved-50k", "🌊", "오만 원 모으기", "누적 절약 50,000원", savedAll, 50_000),
    make("saved-100k", "🏔️", "십만 원 모으기", "누적 절약 100,000원", savedAll, 100_000),
    make("streak-7", "🔥", "7일 연속", "7일 연속으로 기록했어요", streak, 7),
    make("first-challenge", "🏁", "첫 챌린지 완료", "챌린지를 처음 완료했어요", completed, 1),
    make("challenge-3", "🏆", "챌린지 3회", "챌린지를 3번 완료했어요", completed, 3),
    make("goal-month", "🎯", "이번 달 목표 달성", "이번 달 목표를 채웠어요", savedMonth, state.monthlyGoal),
    make("points-1000", "⭐", "개미 포인트 1,000P", "개미 포인트 1,000P 모으기", points, 1_000),
  ];
}

export const GRADE_NOTICE = "개미 포인트와 등급은 이 앱 안에서만 쓰는 성취 기록이에요. 현금이나 쿠폰으로 바꿀 수 없어요.";
