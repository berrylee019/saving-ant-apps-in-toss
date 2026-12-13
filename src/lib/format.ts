/** 1,234,567 처럼 천 단위 쉼표 */
export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return safe.toLocaleString("ko-KR");
}

/** "96,500원" */
export function formatWon(n: number): string {
  return `${formatNumber(n)}원`;
}

/** "1,200 P" */
export function formatPoint(n: number): string {
  return `${formatNumber(n)} P`;
}

/** 입력 문자열에서 숫자만 남겨 정수로 */
export function parseAmount(text: string, max = 99_999_999): number {
  const digits = text.replace(/[^0-9]/g, "").slice(0, 9);
  if (!digits) return 0;
  return Math.min(max, Number(digits));
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}
