import { describe, expect, it } from "vitest";
import {
  abandonChallenge,
  canCheckInToday,
  challengeProgress,
  checkIn,
  checkInActive,
  completeChallenge,
  expectedSavings,
  isValidDays,
  rewardPoints,
  specFromTemplate,
  startChallenge,
} from "../src/domain/challenges";
import { createInitialState, CHALLENGE_TEMPLATES } from "../src/domain/types";

const START = new Date(2026, 11, 13, 10, 0); // 12월 13일
const cafe = CHALLENGE_TEMPLATES[0]; // ☕ 카페 참기, 쉬움, 하루 5,500원

function started(days: number) {
  const result = startChallenge(createInitialState(), specFromTemplate(cafe, days), START);
  if (!result.ok) throw new Error("챌린지가 시작되지 않았어요");
  return result.state;
}

/** 매일 하루씩 체크한 상태를 만들어요 */
function withChecks(state: ReturnType<typeof started>, count: number) {
  let next = state;
  for (let i = 0; i < count; i += 1) {
    next = checkInActive(next, new Date(2026, 11, 13 + i, 10, 0));
  }
  return next;
}

describe("도전 기간·보상 계산", () => {
  it("도전 기간은 1~30일 정수만 받아요", () => {
    expect(isValidDays(1)).toBe(true);
    expect(isValidDays(30)).toBe(true);
    expect(isValidDays(0)).toBe(false);
    expect(isValidDays(31)).toBe(false);
    expect(isValidDays(3.5)).toBe(false);
    expect(isValidDays(Number.NaN)).toBe(false);
  });

  it("예상 절약 목표는 하루 금액 × 기간이에요", () => {
    expect(expectedSavings(5500, 3)).toBe(16_500);
    expect(expectedSavings(5500, 0)).toBe(0);
    expect(expectedSavings(55_000, 31)).toBe(0);
  });

  it("보상 포인트는 난이도별 하루 포인트 × 기간이에요", () => {
    expect(rewardPoints("easy", 3)).toBe(300);
    expect(rewardPoints("normal", 5)).toBe(750);
    expect(rewardPoints("hard", 7)).toBe(1_400);
    expect(rewardPoints("easy", 0)).toBe(0);
  });
});

describe("챌린지 시작", () => {
  it("기간을 정하면 오늘부터 시작해요", () => {
    const result = startChallenge(createInitialState(), specFromTemplate(cafe, 5), START);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.challenge.startDate).toBe("2026-12-13");
    expect(result.challenge.days).toBe(5);
    expect(result.challenge.checkedDates).toEqual([]);
    expect(result.state.activeChallenge?.id).toBe(result.challenge.id);
  });

  it("진행 중인 챌린지가 있으면 새로 시작할 수 없어요", () => {
    const state = started(3);
    const result = startChallenge(state, specFromTemplate(CHALLENGE_TEMPLATES[3], 3), START);
    expect(result).toEqual({ ok: false, reason: "active-exists" });
  });

  it("기간이 범위를 벗어나면 시작하지 않아요", () => {
    const result = startChallenge(createInitialState(), specFromTemplate(cafe, 40), START);
    expect(result).toEqual({ ok: false, reason: "invalid-days" });
  });

  it("나만의 챌린지는 이름이 비어 있으면 시작하지 않아요", () => {
    const result = startChallenge(
      createInitialState(),
      { templateId: "custom", title: "   ", emoji: "✨", categoryId: "etc", difficulty: "easy", dailyAmount: 1000, days: 3 },
      START,
    );
    expect(result).toEqual({ ok: false, reason: "empty-title" });
  });
});

describe("오늘 성공 체크", () => {
  it("같은 날 두 번 체크해도 한 번만 쌓여요", () => {
    const state = started(3);
    const once = checkIn(state.activeChallenge!, START);
    expect(once.checkedDates).toEqual(["2026-12-13"]);
    const twice = checkIn(once, new Date(2026, 11, 13, 22, 0));
    expect(twice.checkedDates).toEqual(["2026-12-13"]);
  });

  it("체크한 날은 다시 체크할 수 없어요", () => {
    const active = checkIn(started(3).activeChallenge!, START);
    expect(canCheckInToday(active, START)).toBe(false);
    expect(canCheckInToday(active, new Date(2026, 11, 14, 9, 0))).toBe(true);
  });

  it("기간이 지난 뒤에는 체크할 수 없어요", () => {
    const active = started(2).activeChallenge!;
    expect(canCheckInToday(active, new Date(2026, 11, 20, 9, 0))).toBe(false);
  });
});

describe("진행률", () => {
  it("3일 중 1일 체크는 33%이고 2일차예요", () => {
    const state = withChecks(started(3), 1);
    const progress = challengeProgress(state.activeChallenge!, new Date(2026, 11, 14, 9, 0));
    expect(progress.dayNo).toBe(2);
    expect(progress.checked).toBe(1);
    expect(progress.percent).toBe(33);
    expect(progress.remainingChecks).toBe(2);
    expect(progress.canComplete).toBe(false);
    expect(progress.periodEnded).toBe(false);
  });

  it("모든 날을 체크하면 완료할 수 있어요", () => {
    const state = withChecks(started(3), 3);
    const progress = challengeProgress(state.activeChallenge!, new Date(2026, 11, 16, 9, 0));
    expect(progress.checked).toBe(3);
    expect(progress.percent).toBe(100);
    expect(progress.remainingChecks).toBe(0);
    expect(progress.canComplete).toBe(true);
    expect(progress.periodEnded).toBe(true);
  });

  it("기간을 넘기면 일차는 마지막 날로 고정돼요", () => {
    const progress = challengeProgress(started(3).activeChallenge!, new Date(2026, 11, 30, 9, 0));
    expect(progress.dayNo).toBe(3);
  });
});

describe("챌린지 완료", () => {
  it("기간 중에 성공 체크가 모자라면 아직 완료할 수 없어요", () => {
    const state = withChecks(started(3), 2);
    const result = completeChallenge(state, new Date(2026, 11, 15, 10, 0));
    expect(result).toEqual({ ok: false, reason: "not-finished" });
  });

  it("1일 챌린지는 시작한 날 체크하면 바로 완료할 수 있어요", () => {
    const state = withChecks(started(1), 1);
    const result = completeChallenge(state, new Date(2026, 11, 13, 20, 0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.completed.points).toBe(100);
  });

  it("기간이 지나면 성공한 날만큼만 포인트를 받고 마칠 수 있어요", () => {
    const state = withChecks(started(3), 2);
    const result = completeChallenge(state, new Date(2026, 11, 16, 9, 0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.completed.checkedDays).toBe(2);
    expect(result.completed.points).toBe(200);
    expect(result.state.pointEntries).toHaveLength(1);
    expect(result.state.pointEntries[0].amount).toBe(200);
  });

  it("한 번도 체크하지 않고 기간이 지나면 포인트 없이 마칠 수 있어요", () => {
    const state = started(3);
    const result = completeChallenge(state, new Date(2026, 11, 20, 9, 0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.completed.points).toBe(0);
    expect(result.state.pointEntries).toHaveLength(0);
    expect(result.state.completedChallenges).toHaveLength(1);
  });

  it("완료하면 포인트가 적립되고 진행 중 챌린지가 비워져요", () => {
    const state = withChecks(started(3), 3);
    const result = completeChallenge(state, new Date(2026, 11, 15, 20, 0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.activeChallenge).toBeNull();
    expect(result.state.completedChallenges).toHaveLength(1);
    expect(result.state.completedChallenges[0]).toMatchObject({ title: "카페 참기", days: 3, points: 300, expectedSaved: 16_500 });
    expect(result.state.pointEntries).toHaveLength(1);
    expect(result.state.pointEntries[0].amount).toBe(300);
    expect(result.state.pointEntries[0].reason).toContain("카페 참기 3일 완료");
  });

  it("같은 상태에서 두 번 완료해도 포인트는 한 번만 쌓여요", () => {
    const state = withChecks(started(3), 3);
    const once = completeChallenge(state, new Date(2026, 11, 15, 20, 0));
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    const twice = completeChallenge(once.state, new Date(2026, 11, 15, 21, 0));
    expect(twice).toEqual({ ok: false, reason: "no-active" });
    expect(once.state.pointEntries).toHaveLength(1);
  });

  it("일주일 챌린지는 7×100P를 받아요", () => {
    const state = withChecks(started(7), 7);
    const result = completeChallenge(state, new Date(2026, 11, 19, 20, 0));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.completed.points).toBe(700);
    expect(result.completed.expectedSaved).toBe(38_500);
  });
});

describe("챌린지 그만두기", () => {
  it("포인트 없이 진행 중 챌린지만 지워요", () => {
    const state = withChecks(started(5), 2);
    const next = abandonChallenge(state);
    expect(next.activeChallenge).toBeNull();
    expect(next.pointEntries).toHaveLength(0);
    expect(next.completedChallenges).toHaveLength(0);
  });
});
