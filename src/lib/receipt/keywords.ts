import type { CategoryId } from "../../domain/types";

/**
 * 영수증·결제 문자에서 카테고리를 추정할 때 쓰는 낱말 사전이에요.
 *
 * - `brands`: 상호명에 자주 나오는 고유 브랜드 (가중치 3)
 * - `words`: 업종을 가리키는 일반 낱말 (가중치 2)
 * - 짧은 영문 브랜드(CU, GS25 등)는 낱말 경계를 확인해서 매칭해요. (예: CUSTOM 안의 CU 는 제외)
 */
export interface CategoryKeywords {
  id: CategoryId;
  brands: string[];
  words: string[];
  /**
   * OCR 이 글자를 비슷한 숫자·기호로 잘못 읽는 경우까지 잡는 패턴이에요.
   * (예: `GS25` → `6525`, `STARBUCKS` → `5TARBUCK5`)
   */
  patterns?: RegExp[];
}

export const CATEGORY_KEYWORDS: CategoryKeywords[] = [
  {
    id: "cafe",
    brands: [
      "스타벅스",
      "투썸",
      "이디야",
      "메가커피",
      "메가엠지씨",
      "컴포즈",
      "빽다방",
      "폴바셋",
      "할리스",
      "파스쿠찌",
      "커피빈",
      "탐앤탐스",
      "엔제리너스",
      "블루보틀",
      "배스킨라빈스",
      "베스킨",
      "던킨",
      "크리스피크림",
      "파리바게뜨",
      "뚜레쥬르",
      "설빙",
      "요거트",
      "스타벅스코리아",
      "STARBUCKS",
      "TWOSOME",
      "EDIYA",
      "MEGACOFFEE",
      "COMPOSE",
      "PAULBASSETT",
      "HOLLYS",
      "COFFEEBEAN",
      "BASKIN",
      "DUNKIN",
      "PARISBAGUETTE",
      "TOUSLESJOURS",
      "BLUEBOTTLE",
    ],
    words: ["카페", "커피", "디저트", "베이커리", "빵집", "케이크", "도넛", "아메리카노", "라떼", "음료"],
    patterns: [/[S5]TARBUCK[S5]/, /[Cc]OFFEE/, /EDIYA/, /MEGA\s?COFFEE/],
  },
  {
    id: "delivery",
    brands: [
      "배달의민족",
      "배민",
      "요기요",
      "쿠팡이츠",
      "땡겨요",
      "교촌",
      "비비큐",
      "BBQ",
      "BHC",
      "굽네",
      "네네치킨",
      "도미노",
      "파파존스",
      "피자헛",
      "맥도날드",
      "롯데리아",
      "버거킹",
      "맘스터치",
      "서브웨이",
      "KFC",
      "김밥천국",
      "본죽",
      "죽이야기",
      "족발",
      "보쌈",
      "마라탕",
      "쌀국수",
      "치킨",
      "피자",
      "버거",
      "DOMINO",
      "PAPAJOHNS",
      "MCDONALD",
      "LOTTERIA",
      "BURGERKING",
      "MOMSTOUCH",
      "SUBWAY",
    ],
    words: ["배달", "포장", "테이크아웃", "음식", "식당", "분식", "중식", "일식", "양식", "한식", "restaurant"],
    patterns: [/BAEMIN/, /YOGIYO/, /COUPANG\s?EATS/, /[D0]OMINO/, /PAPAJOHN[S5]/],
  },
  {
    id: "transit",
    brands: [
      "카카오T",
      "카카오택시",
      "우버",
      "타다",
      "지하철",
      "버스",
      "KTX",
      "SRT",
      "티머니",
      "캐시비",
      "하이패스",
      "GS칼텍스",
      "SK에너지",
      "S-OIL",
      "에쓰오일",
      "HD현대오일",
      "오일뱅크",
      "따릉이",
      "씽씽",
      "지쿠터",
      "카카오바이크",
      "주유소",
      "광역버스",
      "공항버스",
      "KAKAOT",
      "UBER",
      "TADA",
      "KORAIL",
    ],
    words: ["택시", "교통", "주유", "기름", "주차", "통행료", "요금", "승차", "하차", "충전", "티켓", "왕복", "편도"],
    patterns: [/KAKAO\s?T/, /TAX[I1]/, /[S5]-?OIL/, /OILBANK/],
  },
  {
    id: "store",
    brands: [
      "GS25",
      "CU",
      "씨유",
      "세븐일레븐",
      "7-ELEVEN",
      "7ELEVEN",
      "이마트24",
      "이마트에브리데이",
      "미니스톱",
      "홈플러스",
      "롯데마트",
      "코스트코",
      "노브랜드",
      "다이소",
      "올리브영",
      "무신사",
      "유니클로",
      "네이버쇼핑",
      "쿠팡",
      "이마트",
      "약국",
      "EMART",
      "COSTCO",
      "DAISO",
      "OLIVEYOUNG",
      "COUPANG",
    ],
    words: ["편의점", "마트", "슈퍼", "생필품", "잡화", "판매", "소매", "문구", "약국", "의약품", "선물", "쇼핑"],
    patterns: [/[G6][S5]\s?-?\s?2[5S]/, /[Cc][U0]\b/, /[S5]EVEN/, /7\s?-?\s?ELEVEN/, /E[MN]ART/, /COSTCO/],
  },
];

/** 매칭된 카테고리와 그 근거 낱말 */
export interface CategoryMatch {
  id: CategoryId;
  score: number;
  matched: string[];
}

/**
 * 글자에서 카테고리를 추정해요.
 * 점수가 같으면 사전 순서(카페 → 배달 → 교통 → 편의점)를 따라요.
 */
export function matchCategory(text: string): CategoryMatch {
  const haystack = text.toUpperCase();
  let best: CategoryMatch = { id: "etc", score: 0, matched: [] };

  for (const group of CATEGORY_KEYWORDS) {
    let score = 0;
    const matched: string[] = [];
    for (const brand of group.brands) {
      if (containsKeyword(haystack, brand)) {
        score += 3;
        matched.push(brand);
      }
    }
    for (const word of group.words) {
      if (containsKeyword(haystack, word)) {
        score += 2;
        matched.push(word);
      }
    }
    for (const pattern of group.patterns ?? []) {
      const found = haystack.match(pattern);
      if (found) {
        score += 3;
        matched.push(found[0]);
      }
    }
    if (score > best.score) best = { id: group.id, score, matched };
  }

  return best;
}

/**
 * 낱말이 들어 있는지 확인해요.
 * - 한글·긴 영문은 그냥 포함 여부로 봐요. ("스타벅스" ⊂ "스타벅스 강남2호점")
 * - 4자 이하 짧은 영문(CU, KFC, BBQ)은 낱말 경계까지 확인해요. (CUSTOM ⊄ CU)
 */
export function containsKeyword(haystackUpper: string, keyword: string): boolean {
  const key = keyword.toUpperCase();
  if (!key) return false;

  const isShortLatin = /^[A-Z0-9\-]{1,4}$/.test(key);
  if (!isShortLatin) return haystackUpper.includes(key);

  let from = 0;
  while (from <= haystackUpper.length - key.length) {
    const at = haystackUpper.indexOf(key, from);
    if (at < 0) return false;
    const before = at === 0 ? "" : haystackUpper[at - 1];
    const after = haystackUpper[at + key.length] ?? "";
    const beforeOk = before === "" || !/[A-Z0-9]/.test(before);
    const afterOk = after === "" || !/[A-Z0-9]/.test(after);
    if (beforeOk && afterOk) return true;
    from = at + 1;
  }
  return false;
}
