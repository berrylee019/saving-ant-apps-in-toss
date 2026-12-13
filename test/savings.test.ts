import { describe, expect, it } from "vitest";
import {
  addRecord,
  appendRecord,
  categoryTotals,
  createRecord,
  goalProgress,
  longestStreak,
  monthlySaved,
  recordsOfMonth,
  removeRecord,
  restoreRecord,
  topCategory,
  totalSaved,
} from "../src/domain/savings";
import { createInitialState, type SavingRecord } from "../src/domain/types";

const TODAY = new Date(2026, 11, 13, 9, 30); // 2026-12-13 (일)

function recordAt(amount: number, date: string, categoryId: SavingRecord["categoryId"] = "cafe"): SavingRecord {
  return {
    id: `r-${date}-${amount}-${categoryId}`,
    date,
    at: new Date(`${date}T10:00:00`).getTime(),
    categoryId,
    amount,
    memo: "",
  };
}

describe("절약 기록", () => {
  it("금액이 1원 미만이면 기록을 만들지 않아요", () => {
    expect(createRecord({ amount: 0, categoryId: "cafe", memo: "" }, TODAY)).toBeNull();
    expect(createRecord({ amount: -500, categoryId: "cafe", memo: "" }, TODAY)).toBeNull();
    expect(createRecord({ amount: Number.NaN, categoryId: "cafe", memo: "" }, TODAY)).toBeNull();
  });

  it("기록에는 오늘 날짜와 입력한 금액·메모가 담겨요", () => {
    const record = createRecord({ amount: 5500, categoryId: "cafe", memo: "  커피 대신  " }, TODAY);
    expect(record).not.toBeNull();
    expect(record!.date).toBe("2026-12-13");
    expect(record!.amount).toBe(5500);
    expect(record!.memo).toBe("커피 대신");
    expect(record!.categoryId).toBe("cafe");
  });

  it("기록은 최신순으로 쌓이고, 삭제했다가 되돌릴 수 있어요", () => {
    let state = createInitialState();
    const first = createRecord({ amount: 3500, categoryId: "store", memo: "" }, new Date(2026, 11, 13, 8, 0))!;
    const second = createRecord({ amount: 8000, categoryId: "transit", memo: "" }, new Date(2026, 11, 13, 12, 0))!;
    state = appendRecord(state, first);
    state = appendRecord(state, second);
    expect(state.records.map((r) => r.id)).toEqual([second.id, first.id]);

    state = removeRecord(state, second.id);
    expect(state.records).toHaveLength(1);

    state = restoreRecord(state, second);
    expect(state.records.map((r) => r.id)).toEqual([second.id, first.id]);

    // 이미 있는 기록을 다시 되돌려도 중복되지 않아요.
    state = restoreRecord(state, second);
    expect(state.records).toHaveLength(2);
  });

  it("이번 달 합계는 이번 달 기록만 더해요", () => {
    const records = [recordAt(5500, "2026-12-01"), recordAt(18000, "2026-12-13", "delivery"), recordAt(3500, "2026-11-30")];
    expect(monthlySaved(records, "2026-12")).toBe(23500);
    expect(recordsOfMonth(records, "2026-12")).toHaveLength(2);
    expect(totalSaved(records)).toBe(27000);
  });

  it("카테고리별 합계를 카테고리 전부에 대해 돌려줘요", () => {
    const records = [recordAt(5500, "2026-12-02"), recordAt(5500, "2026-12-03"), recordAt(18000, "2026-12-04", "delivery")];
    const totals = categoryTotals(records, "2026-12");
    expect(totals.cafe).toBe(11000);
    expect(totals.delivery).toBe(18000);
    expect(totals.transit).toBe(0);
    expect(totals.store).toBe(0);
    expect(totals.etc).toBe(0);
    expect(topCategory(totals)).toEqual({ id: "delivery", amount: 18000 });
  });

  it("기록 추가 함수는 범위를 벗어난 금액을 무시해요", () => {
    const state = addRecord(createInitialState(), { amount: 50_000_000, categoryId: "etc", memo: "" }, TODAY);
    expect(state.records).toHaveLength(0);
  });
});

describe("도넛 달성률 계산", () => {
  it("96,500원 / 150,000원은 64.3%이고 53,500원이 남아요", () => {
    const progress = goalProgress(96_500, 150_000);
    expect(progress.percent).toBe(64.3);
    expect(progress.ratio).toBeCloseTo(0.6433, 3);
    expect(progress.remain).toBe(53_500);
    expect(progress.reached).toBe(false);
  });

  it("목표를 넘기면 100%에서 멈추고 달성으로 표시해요", () => {
    const progress = goalProgress(200_000, 150_000);
    expect(progress.ratio).toBe(1);
    expect(progress.percent).toBe(133.3);
    expect(progress.remain).toBe(0);
    expect(progress.reached).toBe(true);
  });

  it("목표가 0이거나 비어 있으면 0%로 안전하게 처리해요", () => {
    for (const goal of [0, -100, Number.NaN]) {
      const progress = goalProgress(10_000, goal);
      expect(progress.percent).toBe(0);
      expect(progress.ratio).toBe(0);
      expect(progress.reached).toBe(false);
    }
  });

  it("기록이 없으면 0%예요", () => {
    expect(goalProgress(0, 150_000).percent).toBe(0);
  });
});

describe("연속 기록", () => {
  it("연속된 날짜가 이어지면 일수를 세요", () => {
    const records = ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"].map((d) => recordAt(1000, d));
    expect(longestStreak(records)).toBe(4);
  });

  it("같은 날 기록이 여러 개여도 하루로 세고, 끊기면 다시 세요", () => {
    const records = [
      recordAt(1000, "2026-12-01"),
      recordAt(2000, "2026-12-01"),
      recordAt(1000, "2026-12-03"),
      recordAt(1000, "2026-12-04"),
      recordAt(1000, "2026-12-05"),
    ];
    expect(longestStreak(records)).toBe(3);
  });

  it("기록이 없으면 0이에요", () => {
    expect(longestStreak([])).toBe(0);
  });
});
