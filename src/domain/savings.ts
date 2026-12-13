import { dateKey } from "../lib/date";
import { makeId } from "../lib/format";
import type { AppState, CategoryId, SavingRecord } from "./types";
import { CATEGORIES } from "./types";

export const MIN_RECORD_AMOUNT = 1;
export const MAX_RECORD_AMOUNT = 9_999_999;

export interface RecordInput {
  amount: number;
  categoryId: CategoryId;
  memo: string;
}

/** 금액이 기록할 수 있는 범위인지 */
export function validateAmount(amount: number): "ok" | "too-small" | "too-large" {
  if (!Number.isFinite(amount) || amount < MIN_RECORD_AMOUNT) return "too-small";
  if (amount > MAX_RECORD_AMOUNT) return "too-large";
  return "ok";
}

/** 금액·메모를 검사해 새 기록을 만들어요. 금액이 범위를 벗어나면 null */
export function createRecord(input: RecordInput, now: Date): SavingRecord | null {
  if (validateAmount(input.amount) !== "ok") return null;
  const memo = input.memo.trim().slice(0, 40);
  return {
    id: makeId("rec"),
    date: dateKey(now),
    at: now.getTime(),
    categoryId: input.categoryId,
    amount: Math.round(input.amount),
    memo,
  };
}

export function appendRecord(state: AppState, record: SavingRecord): AppState {
  if (state.records.some((r) => r.id === record.id)) return state;
  return { ...state, records: [record, ...state.records] };
}

export function addRecord(state: AppState, input: RecordInput, now: Date): AppState {
  const record = createRecord(input, now);
  if (!record) return state;
  return appendRecord(state, record);
}

export function removeRecord(state: AppState, id: string): AppState {
  return { ...state, records: state.records.filter((r) => r.id !== id) };
}

/** 지운 기록을 같은 순서로 되돌려 놓아요. 이미 있으면 그대로 */
export function restoreRecord(state: AppState, record: SavingRecord): AppState {
  if (state.records.some((r) => r.id === record.id)) return state;
  const records = [...state.records, record].sort((a, b) => b.at - a.at);
  return { ...state, records };
}

export function recordsOfMonth(records: SavingRecord[], monthKey: string): SavingRecord[] {
  return records.filter((r) => r.date.startsWith(monthKey));
}

/** 이번 달 절약 합계 */
export function monthlySaved(records: SavingRecord[], monthKey: string): number {
  return recordsOfMonth(records, monthKey).reduce((sum, r) => sum + r.amount, 0);
}

/** 전체 기간 절약 합계 */
export function totalSaved(records: SavingRecord[]): number {
  return records.reduce((sum, r) => sum + r.amount, 0);
}

export type CategoryTotals = Record<CategoryId, number>;

export function emptyCategoryTotals(): CategoryTotals {
  const totals = {} as CategoryTotals;
  for (const c of CATEGORIES) totals[c.id] = 0;
  return totals;
}

export function categoryTotals(records: SavingRecord[], monthKey: string): CategoryTotals {
  const totals = emptyCategoryTotals();
  for (const record of recordsOfMonth(records, monthKey)) {
    totals[record.categoryId] = (totals[record.categoryId] ?? 0) + record.amount;
  }
  return totals;
}

export interface GoalProgress {
  saved: number;
  goal: number;
  /** 0 ~ 1 (100%를 넘어도 1) */
  ratio: number;
  /** 소수 한 자리 퍼센트 */
  percent: number;
  remain: number;
  reached: boolean;
}

export function goalProgress(saved: number, goal: number): GoalProgress {
  const safeGoal = Number.isFinite(goal) && goal > 0 ? Math.round(goal) : 0;
  const safeSaved = Number.isFinite(saved) && saved > 0 ? Math.round(saved) : 0;
  if (safeGoal <= 0) {
    return { saved: safeSaved, goal: 0, ratio: 0, percent: 0, remain: 0, reached: false };
  }
  const rawRatio = safeSaved / safeGoal;
  const ratio = Math.max(0, Math.min(1, rawRatio));
  return {
    saved: safeSaved,
    goal: safeGoal,
    ratio,
    percent: Math.round(rawRatio * 1000) / 10,
    remain: Math.max(0, safeGoal - safeSaved),
    reached: safeSaved >= safeGoal,
  };
}

/** 가장 많이 아낀 카테고리 (기록이 없으면 null) */
export function topCategory(totals: CategoryTotals): { id: CategoryId; amount: number } | null {
  let best: { id: CategoryId; amount: number } | null = null;
  for (const c of CATEGORIES) {
    const amount = totals[c.id] ?? 0;
    if (amount > 0 && (!best || amount > best.amount)) best = { id: c.id, amount };
  }
  return best;
}

/** 연속 기록 일수 중 가장 길었던 값 */
export function longestStreak(records: SavingRecord[]): number {
  const days = [...new Set(records.map((r) => r.date))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of days) {
    if (prev === null) {
      run = 1;
    } else {
      const prevDate = new Date(`${prev}T00:00:00`);
      const next = new Date(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate() + 1);
      const expected = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
      run = expected === day ? run + 1 : 1;
    }
    if (run > best) best = run;
    prev = day;
  }
  return best;
}
