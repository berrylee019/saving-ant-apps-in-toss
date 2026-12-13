import { describe, expect, it } from "vitest";
import { GRADES, computeBadges, gradeFor, gradeProgress, totalPoints } from "../src/domain/rewards";
import { appendRecord } from "../src/domain/savings";
import { createInitialState, type SavingRecord } from "../src/domain/types";

const NOW = new Date(2026, 11, 13, 10, 0);

function record(amount: number, date: string): SavingRecord {
  return {
    id: `r-${date}-${amount}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    at: new Date(`${date}T10:00:00`).getTime(),
    categoryId: "cafe",
    amount,
    memo: "",
  };
}

describe("개미 등급", () => {
  it("포인트에 따라 등급이 올라가요", () => {
    expect(gradeFor(0).name).toBe("알개미");
    expect(gradeFor(499).name).toBe("알개미");
    expect(gradeFor(500).name).toBe("일개미");
    expect(gradeFor(1_499).name).toBe("일개미");
    expect(gradeFor(1_500).name).toBe("부지런한 개미");
    expect(gradeFor(3_000).name).toBe("저축왕 여왕개미");
    expect(gradeFor(99_999).name).toBe("저축왕 여왕개미");
  });

  it("다음 등급까지 남은 포인트를 계산해요", () => {
    const progress = gradeProgress(800);
    expect(progress.current.id).toBe("worker");
    expect(progress.next?.id).toBe("diligent");
    expect(progress.toNext).toBe(700);
    expect(progress.percent).toBe(30);
    expect(gradeProgress(GRADES[GRADES.length - 1].min).next).toBeNull();
  });

  it("적립 내역을 모두 더한 값이 누적 포인트예요", () => {
    const state = createInitialState();
    state.pointEntries = [
      { id: "a", at: 1, amount: 300, reason: "카페 참기 3일 완료" },
      { id: "b", at: 2, amount: 700, reason: "카페 참기 7일 완료" },
    ];
    expect(totalPoints(state)).toBe(1_000);
  });
});

describe("달성 배지", () => {
  it("처음에는 아무 배지도 없어요", () => {
    const badges = computeBadges(createInitialState(), NOW);
    expect(badges.every((b) => !b.unlocked)).toBe(true);
    expect(badges).toHaveLength(10);
  });

  it("기록 한 건과 누적 금액에 따라 배지가 열려요", () => {
    let state = createInitialState();
    state = appendRecord(state, record(5_500, "2026-12-13"));
    let badges = computeBadges(state, NOW);
    expect(badges.find((b) => b.id === "first-record")?.unlocked).toBe(true);
    expect(badges.find((b) => b.id === "saved-10k")?.unlocked).toBe(false);

    state = appendRecord(state, record(6_000, "2026-12-12"));
    badges = computeBadges(state, NOW);
    expect(badges.find((b) => b.id === "saved-10k")?.unlocked).toBe(true);
    expect(badges.find((b) => b.id === "saved-10k")?.progress).toEqual({ current: 10_000, target: 10_000 });
  });

  it("오래된 달 기록은 이번 달 목표 배지에 들어가지 않아요", () => {
    let state = createInitialState();
    state = { ...state, monthlyGoal: 8_000 };
    state = appendRecord(state, record(9_000, "2026-11-20"));
    expect(computeBadges(state, NOW).find((b) => b.id === "goal-month")?.unlocked).toBe(false);
    state = appendRecord(state, record(9_000, "2026-12-02"));
    expect(computeBadges(state, NOW).find((b) => b.id === "goal-month")?.unlocked).toBe(true);
  });

  it("완료한 챌린지와 포인트로 열리는 배지도 있어요", () => {
    const state = createInitialState();
    state.completedChallenges = [
      { id: "c1", title: "카페 참기", emoji: "☕", days: 3, points: 300, expectedSaved: 16_500, completedAt: 1 },
    ];
    state.pointEntries = [{ id: "p1", at: 1, amount: 300, reason: "카페 참기 3일 완료" }];
    const badges = computeBadges(state, NOW);
    expect(badges.find((b) => b.id === "first-challenge")?.unlocked).toBe(true);
    expect(badges.find((b) => b.id === "challenge-3")?.unlocked).toBe(false);
    expect(badges.find((b) => b.id === "points-1000")?.unlocked).toBe(false);
  });
});
