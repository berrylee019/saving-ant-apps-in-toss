const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** 로컬 날짜 기준 YYYY-MM-DD */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 로컬 날짜 기준 YYYY-MM */
export function monthKeyOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}

/** 달력 기준으로 fromKey에서 n일 뒤(음수면 앞) */
export function addDays(key: string, n: number): string {
  const base = parseDateKey(key);
  return dateKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));
}

/** 달력 기준 두 날짜 사이의 일수 (toKey - fromKey). 서머타임 영향 없음 */
export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return `${y}년 ${m}월`;
}

/** "12월 13일 (일)" */
export function koreanDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

/** "12.13" 처럼 짧게 */
export function shortDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}.${pad(d.getDate())}`;
}

/** 기간 표시: "12.13 ~ 12.15" */
export function periodLabel(startKey: string, days: number): string {
  return `${shortDate(startKey)} ~ ${shortDate(addDays(startKey, Math.max(0, days - 1)))}`;
}
