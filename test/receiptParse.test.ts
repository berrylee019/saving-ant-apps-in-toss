import { describe, expect, it } from "vitest";
import { extractAmount, normalizeReceiptText, parseReceiptText } from "../src/lib/receipt/parse";
import { containsKeyword, matchCategory } from "../src/lib/receipt/keywords";

/**
 * 영수증·결제 문자 파서 테스트
 *
 * `[실제 OCR]` 로 표시한 글자는 public/tesseract 의 실제 엔진(scripts/ocr-smoke.mjs)으로
 * 합성 영수증 사진을 읽어 나온 **진짜 결과**예요. (인식 오류까지 그대로 담아 두었어요)
 */

describe("금액 찾기", () => {
  it("[실제 OCR] 카페 영수증에서 합계금액 16,000원을 찾아요", () => {
    const text = [
      "스타벅스 강남2호점",
      "사업자123-45-67890",
      "아메리카노ㅜ 4,500",
      "카페라떼ㅜ 5,000",
      "샌드위치 _ 6500",
      "합계금액 _ 16,000",
      "부가세      1,454",
      "2026-12-17 14:21",
      "신용카드 승인 16,000원",
    ].join("\n");

    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 16_000, source: "keyword" });
  });

  it("[실제 OCR] 편의점 영수증에서 총구입금액 4,700원을 찾아요 (승인번호는 건너뛰어요)", () => {
    const text = [
      "6525 미사점",
      "2026.12.16 21:04",
      "삼각김밥2 2,600",
      "컵라면 _ 1,200",
      "생순 . 900",
      "총구입금액 4,700",
      "카드결제 4,700",
      "승인번호30291834",
    ].join("\n");

    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 4_700, source: "keyword" });
  });

  it("[실제 OCR] 배달 영수증에서 결제금액 23,000원(배달팁 포함)을 찾아요", () => {
    const text = ["배달의민족", "주문내역", "치킨세트 .21,000", "배달팁 _ 2,000", "결제금액 23,000", "2026-12-15 19:40"].join("\n");
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 23_000, source: "keyword" });
  });

  it("[실제 OCR] 택시 영수증에서 총결제금액 11,000원을 찾아요", () => {
    const text = [
      "카카오 택시",
      "운행일시 2026-12-14 23:10",
      "기본요금 _4,800",
      "거리요금 _ 6,200",
      "총결제금액 11,000",
      "뼈농협카드1234",
    ].join("\n");
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 11_000, source: "keyword" });
  });

  it("카드 승인 문자에서 승인 금액을 고르고 누적 금액은 무시해요", () => {
    const text = "[Web발신] NH농협카드 승인 12,000원 스타벅스 12/17 14:21 누적 1,234,567원";
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 12_000, source: "keyword" });
  });

  it("할인 전 합계와 실제 결제금액이 다르면 결제금액을 골라요", () => {
    const text = ["이마트 하남점", "합계 30,000", "할인 3,000", "결제금액 27,000"].join("\n");
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 27_000, source: "keyword" });
  });

  it("부가세·수량 줄은 합계로 착각하지 않아요", () => {
    const text = ["김밥천국", "김밥 2개 6,000", "부가세 545", "합계금액 6,000"].join("\n");
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 6_000, source: "keyword" });
  });

  it("합계 줄이 없으면 그럴듯한 금액 중 가장 큰 값을 채워요 (fallback)", () => {
    const text = ["스타벅스 역삼점", "아메리카노 5,500", "카페라떼 6,000"].join("\n");
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 6_000, source: "fallback" });
  });

  it("금액이 전혀 없으면 0을 돌려주고 자동 채움을 하지 않아요", () => {
    expect(extractAmount(normalizeReceiptText("영수증"))).toEqual({ amount: 0, source: "none" });
    expect(extractAmount(normalizeReceiptText(""))).toEqual({ amount: 0, source: "none" });
  });

  it("날짜·시간·카드번호는 금액으로 세지 않아요", () => {
    const text = ["가맹점", "2026-12-17 14:21", "카드 4111-****-****-1234", "합계 8,000"].join("\n");
    expect(extractAmount(normalizeReceiptText(text))).toEqual({ amount: 8_000, source: "keyword" });
  });
});

describe("글자 정리 (OCR 오류 복구)", () => {
  it("숫자 자리에 들어간 글자를 숫자로 되돌려요", () => {
    expect(normalizeReceiptText("합계 16,OOO")).toBe("합계 16,000");
    expect(normalizeReceiptText("결제금액 l2,500")).toBe("결제금액 12,500");
  });

  it("숫자 사이 공백과 '원' 앞 공백을 붙여요", () => {
    expect(normalizeReceiptText("합계 1 6 , 0 0 0 원")).toBe("합계 16,000원");
  });

  it("전각 숫자는 반각으로 바꿔요", () => {
    expect(normalizeReceiptText("합계 １２，０００")).toBe("합계 12,000");
  });
});

describe("카테고리 추정", () => {
  it("[실제 OCR] 상호명으로 카테고리를 고르요", () => {
    expect(matchCategory("스타벅스 강남2호점").id).toBe("cafe");
    expect(matchCategory("배달의민족").id).toBe("delivery");
    expect(matchCategory("카카오 택시").id).toBe("transit");
    expect(matchCategory("GS25 미사점").id).toBe("store");
  });

  it("OCR 이 GS25 를 6525 로 읽어도 편의점으로 알아봐요", () => {
    expect(matchCategory("6525 미사점").id).toBe("store");
  });

  it("짧은 영문 브랜드는 낱말 경계를 지켜요 (CUSTOM 은 CU 가 아니에요)", () => {
    expect(containsKeyword("CUSTOM DESIGN", "CU")).toBe(false);
    expect(containsKeyword("CU 미사점", "CU")).toBe(true);
    expect(containsKeyword("GS25 미사점", "GS25")).toBe(true);
  });

  it("업종 낱말만 있어도 카테고리를 채워요", () => {
    expect(matchCategory("동네 편의점").id).toBe("store");
    expect(matchCategory("주유소").id).toBe("transit");
    expect(matchCategory("미용실").id).toBe("etc");
  });
});

describe("한 번에 채우기 (parseReceiptText)", () => {
  it("[실제 OCR] 카페 영수증 → 금액·카테고리·메모를 모두 채워요", () => {
    const text = [
      "스타벅스 강남2호점",
      "사업자123-45-67890",
      "아메리카노ㅜ 4,500",
      "카페라떼ㅜ 5,000",
      "샌드위치 _ 6500",
      "합계금액 _ 16,000",
      "부가세      1,454",
      "2026-12-17 14:21",
      "신용카드 승인 16,000원",
    ].join("\n");

    const parsed = parseReceiptText(text);
    expect(parsed.amount).toBe(16_000);
    expect(parsed.categoryId).toBe("cafe");
    expect(parsed.memo).toContain("스타벅스");
    expect(parsed.amountSource).toBe("keyword");
  });

  it("[실제 OCR] 편의점 영수증 → 편의점 카테고리와 4,700원", () => {
    const text = [
      "6525 미사점",
      "2026.12.16 21:04",
      "삼각김밥2 2,600",
      "컵라면 _ 1,200",
      "생순 . 900",
      "총구입금액 4,700",
      "카드결제 4,700",
      "승인번호30291834",
    ].join("\n");

    const parsed = parseReceiptText(text);
    expect(parsed.amount).toBe(4_700);
    expect(parsed.categoryId).toBe("store");
  });

  it("카드 승인 문자 → 카테고리 카페·12,000원·상호명", () => {
    const parsed = parseReceiptText("[Web발신] NH농협카드 승인 12,000원 스타벅스 12/17 14:21 누적 1,234,567원");
    expect(parsed.amount).toBe(12_000);
    expect(parsed.categoryId).toBe("cafe");
    expect(parsed.memo).toContain("스타벅스");
    expect(parsed.memo.length).toBeLessThanOrEqual(20);
  });

  it("금액을 못 찾으면 카테고리도 비워 두고 화면에서 직접 고르게 해요", () => {
    const parsed = parseReceiptText("감사합니다");
    expect(parsed.amount).toBe(0);
    expect(parsed.amountSource).toBe("none");
    expect(parsed.categoryId).toBe("etc");
  });
});
