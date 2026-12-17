import type { CategoryId } from "../../domain/types";
import { matchCategory } from "./keywords";

/**
 * 영수증 사진에서 뽑은 글자(OCR)나 결제 문자를 읽어
 * **아낀 금액·카테고리·메모**를 채워 주는 파서예요. (순수 함수 — 사진·네트워크 없이 동작)
 *
 * 사용자는 이렇게 채워진 값을 보고 틀린 부분만 고쳐 저장해요.
 * 그래서 "정확히 맞히기"보다 **쓸 만한 값을 빨리 채우고, 근거를 함께 보여 주기**를 목표로 해요.
 */

/** 금액·내역을 찾은 결과 */
export interface ParsedReceipt {
  /** 찾은 금액(원). 못 찾으면 0 */
  amount: number;
  /** 추정 카테고리 (못 찾으면 etc) */
  categoryId: CategoryId;
  /** 메모로 채울 상호명 (없으면 빈 문자열) */
  memo: string;
  /** 상호명 (메모와 같은 값, 화면 안내에 써요) */
  merchant: string | null;
  /** 카테고리 판단에 쓰인 낱말들 */
  matchedKeywords: string[];
  /** 금액을 어떻게 찾았는지: 합계/승인 줄(keyword) · 가장 큰 금액(fallback) · 못 찾음(none) */
  amountSource: "keyword" | "fallback" | "none";
  /** 정리된 글자 줄 (안내·디버깅용) */
  lines: string[];
}

/** 결제·승인 금액을 가리키는 낱말 — 실제로 낸 돈이라 가장 높은 점수 */
const STRONG_KEYWORDS = [
  "결제금액",
  "결제 금액",
  "승인금액",
  "승인 금액",
  "청구금액",
  "청구 금액",
  "출금금액",
  "사용금액",
  "받을금액",
  "거래금액",
  "판매금액",
  "결제",
  "승인",
  "출금",
  "사용",
];

/** 합계를 가리키는 낱말 — 할인 전 금액일 수 있어 결제금액보다 조금 낮게 봐요 */
const TOTAL_KEYWORDS = [
  "합계",
  "총액",
  "총구입",
  "총 구입",
  "총결제",
  "총 결제",
  "합계금액",
  "total",
  "grand",
];

/** 이 낱말이 가까이 있으면 금액 후보에서 아예 빼요 */
const HARD_EXCLUDE = [
  "누적",
  "잔액",
  "잔여",
  "한도",
  "승인번호",
  "카드번호",
  "사업자",
  "전화",
  "연락처",
  "주소",
  "일시",
  "시간",
  "포인트",
  "적립",
  "할인",
  "예상",
  "회원",
];

/** 합계 줄이 아닐 때만 빼는 낱말 (부가세·수량 등) */
const SOFT_EXCLUDE = ["부가세", "세액", "과세", "면세", "봉사료", "공급가", "단가", "수량", "개수", "배송비"];

/** 상호명으로 쓰면 안 되는 낱말 */
const NOT_MERCHANT = [
  "영수증",
  "주문내역",
  "주문번호",
  "결제내역",
  "사업자",
  "대표자",
  "전화",
  "주소",
  "승인",
  "카드",
  "일시",
  "합계",
  "총액",
  "부가세",
  "매출",
  "고객",
  "POS",
  "web발신",
  "웹발신",
];

const FULL_WIDTH_MAP: Record<string, string> = {
  "０": "0",
  "１": "1",
  "２": "2",
  "３": "3",
  "４": "4",
  "５": "5",
  "６": "6",
  "７": "7",
  "８": "8",
  "９": "9",
  "，": ",",
  "．": ".",
  "：": ":",
  "－": "-",
  "　": " ",
  "￦": "원",
};

/** OCR 이 자주 헷갈리는 글자를 숫자로 되돌려요 (숫자가 섞인 토큰에만 적용) */
const OCR_DIGIT_MAP: Record<string, string> = {
  O: "0",
  o: "0",
  Q: "0",
  D: "0",
  I: "1",
  l: "1",
  "|": "1",
  "!": "1",
  S: "5",
  B: "8",
  Z: "2",
  G: "6",
};

/**
 * 글자를 비교하기 좋게 정리해요.
 * - 전각 문자 → 반각, 특수 공백 제거
 * - `16,OOO` 처럼 OCR 이 숫자 자리에 글자를 넣은 토큰 복구
 * - `16,000 원` → `16,000원`
 * - `1 6 , 0 0 0` 처럼 숫자 사이에 공백이 끼면 붙이기
 */
export function normalizeReceiptText(raw: string): string {
  if (!raw) return "";

  let text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b-\u200f\uFEFF]/g, "")
    .replace(/[０-９，．：－　￦]/g, (ch) => FULL_WIDTH_MAP[ch] ?? ch);

  // 토큰 단위 OCR 숫자 복구 — `16,OOO` · `l2,500원` 처럼 천 단위 구분자가 있는 토큰만 대상으로 해요.
  // (GS25·CU 처럼 글자가 섞인 상호명을 숫자로 바꾸지 않으려고 구분자를 기준으로 삼아요)
  text = text.replace(/[0-9A-Za-z|!]+(?:[,.][0-9A-Za-z|!]+)+(?:원)?/g, (token) => {
    if (!/[0-9]/.test(token)) return token;
    if (!/[A-Za-z|!]/.test(token)) return token;
    return token.replace(/[A-Za-z|!]/g, (ch) => OCR_DIGIT_MAP[ch] ?? ch);
  });

  text = text.replace(/\s+원/g, "원");

  // "1 6 , 0 0 0" → "16,000" (숫자를 하나씩 띄어 쓴 줄만)
  text = text
    .split("\n")
    .map((line) => {
      const spacedDigits = line.match(/\d\s+(?=,?\s?\d)/g) ?? [];
      if (spacedDigits.length < 3) return line;
      return line.replace(/(?<=[\d,])\s+(?=[\d,])/g, "");
    })
    .join("\n");

  return text;
}

interface AmountCandidate {
  amount: number;
  score: number;
  hasWon: boolean;
  index: number;
}

/** 라벨(금액 앞에 붙은 글자)이 가리키는 점수 — 결제·승인 금액이 합계보다 높아요 */
function labelScore(label: string): number {
  const lower = label.toLowerCase();
  if (STRONG_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) return 120;
  if (TOTAL_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) return 100;
  return 0;
}

/** 날짜·시간·카드번호·전화번호처럼 금액이 아닌 숫자 구간 */
function nonAmountSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const patterns = [
    /\d{1,4}(?:[-.:/]\d{1,4}){1,3}/g, // 2026-12-17, 21:04, 123-45-67890, 4111-****-****
    /\d{2,4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일/g, // 2026년 12월 17일
    /\d[\d*]{2,}-[\d*]+(?:-[\d*]+)*/g, // 가운데 가린 카드번호
  ];
  for (const pattern of patterns) {
    for (const m of text.matchAll(pattern)) {
      const start = m.index ?? 0;
      spans.push([start, start + m[0].length]);
    }
  }
  return spans;
}

function withinSpans(index: number, spans: Array<[number, number]>): boolean {
  return spans.some(([start, end]) => index >= start && index < end);
}

/**
 * 글자에서 금액 후보를 뽑고 점수를 매겨요.
 *
 * 영수증은 "라벨 + 금액" 으로 적혀 있어서, 앞에 붙은 라벨(최대 24자)을 보고 판단해요.
 * 예) `합계금액   16,000` → 라벨 "합계금액" / `승인 12,000원 스타벅스` → 라벨 "승인"
 */
function scoreAmounts(text: string): AmountCandidate[] {
  const spans = nonAmountSpans(text);
  const candidates: AmountCandidate[] = [];
  const numberPattern = /\d{1,3}(?:,\d{3})+(?:\s*원)?|\d{2,9}(?:\s*원)?/g;
  let prevEnd = 0;

  for (const m of text.matchAll(numberPattern)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const label = text.slice(Math.max(0, prevEnd, start - 24), start);
    prevEnd = end;

    if (withinSpans(start, spans)) continue;

    const token = m[0];
    const amount = Number(token.replace(/[^\d]/g, ""));
    if (!Number.isFinite(amount) || amount < 100) continue;

    const hasWon = /원\s*$/.test(token);
    const trailing = text.slice(end, end + 8);

    // 라벨에 합계·결제 낱말이 없으면 앞 줄 끝을 라벨로 봐요. (`합계\n16,000` 같은 두 줄짜리)
    let score = labelScore(label);
    if (score === 0) {
      const lineBreak = label.lastIndexOf("\n");
      if (lineBreak >= 0) score = labelScore(label.slice(0, lineBreak));
    }

    const hardExclude = HARD_EXCLUDE.some((k) => label.includes(k) || trailing.includes(k));
    if (hardExclude && score === 0) continue;
    if (hardExclude && score > 0) score = 0; // `승인번호 30291834` 처럼 같은 줄에 있으면 버려요.

    if (SOFT_EXCLUDE.some((k) => label.includes(k)) && score === 0) score -= 70;
    if (hasWon) score += 8;
    if (amount > 1_000_000) score -= 25;

    candidates.push({ amount, score, hasWon, index: start });
  }

  return candidates;
}

/** 영수증 글자에서 "아낀 금액"을 찾아요 */
export function extractAmount(text: string): { amount: number; source: "keyword" | "fallback" | "none" } {
  const candidates = scoreAmounts(text);
  if (candidates.length === 0) return { amount: 0, source: "none" };

  const best = candidates.reduce((a, b) => (b.score > a.score || (b.score === a.score && b.amount > a.amount) ? b : a));
  // 합계·결제 줄에서 찾은 경우
  if (best.score >= 100 && best.amount >= 100) return { amount: best.amount, source: "keyword" };

  // 합계 낱말이 없으면: 그럴듯한 금액 중 가장 큰 값 (품목 합계일 가능성)
  const plausible = candidates
    .filter((c) => c.score > -30 && c.amount <= 1_000_000 && (c.hasWon || c.score >= 0))
    .sort((a, b) => b.amount - a.amount);
  if (plausible.length > 0) return { amount: plausible[0].amount, source: "fallback" };

  return { amount: 0, source: "none" };
}

function cleanMerchant(raw: string): string {
  let text = raw
    .replace(/\[?(web|웹)\s*발신\]?/gi, " ")
    .replace(/\d{1,4}(?:[-.:/]\d{1,4}){1,3}/g, " ")
    .replace(/\d[\d,]*\s*원/g, " ")
    .replace(/(승인|결제|출금|사용|일시|합계|총액|카드|번호|누적|잔액)/g, " ")
    .replace(/[|_*#<>[\](){}~`'"+=\\/→:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 앞뒤에 남은 조사·기호 정리
  text = text.replace(/^[\s\-–·,.]+|[\s\-–·,.]+$/g, "");
  if (text.length > 20) text = text.slice(0, 20).trim();
  return text;
}

function looksLikeMerchant(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 2 || trimmed.length > 40) return false;
  const lower = trimmed.toLowerCase();
  if (NOT_MERCHANT.some((w) => lower.includes(w.toLowerCase()))) return false;
  const digits = (trimmed.match(/\d/g) ?? []).length;
  if (digits / trimmed.length > 0.4) return false;
  // 한글이나 영문 알파벳이 있어야 해요.
  return /[가-힣]/.test(trimmed) || /[A-Za-z]{2,}/.test(trimmed);
}

/** 상호명(가맹점)을 찾아요 — 카테고리 사전에 걸린 브랜드를 우선해요 */
export function extractMerchant(text: string, lines: string[]): string | null {
  const category = matchCategory(text);
  for (const token of category.matched) {
    if (!token) continue;
    const needle = token.toUpperCase();
    const line = lines.find((l) => l.toUpperCase().includes(needle));
    if (!line) continue;
    const cleaned = cleanMerchant(line);
    if (cleaned.length >= 2) return cleaned;
  }

  for (const line of lines.slice(0, 4)) {
    if (!looksLikeMerchant(line)) continue;
    const cleaned = cleanMerchant(line);
    if (cleaned.length >= 2) return cleaned;
  }

  return null;
}

/**
 * 영수증 OCR 글자나 결제 문자를 읽어 자동 채움 값을 만들어요.
 * 글자가 비었거나 너무 짧으면 아무것도 채우지 않아요. (amount 0)
 */
export function parseReceiptText(raw: string): ParsedReceipt {
  const text = normalizeReceiptText(raw);
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (text.replace(/\s/g, "").length < 4) {
    return {
      amount: 0,
      categoryId: "etc",
      memo: "",
      merchant: null,
      matchedKeywords: [],
      amountSource: "none",
      lines,
    };
  }

  const { amount, source } = extractAmount(text);
  const category = matchCategory(text);
  const merchant = extractMerchant(text, lines);

  return {
    amount,
    categoryId: amount > 0 ? category.id : "etc",
    memo: merchant ?? "",
    merchant,
    matchedKeywords: category.matched,
    amountSource: source,
    lines,
  };
}
