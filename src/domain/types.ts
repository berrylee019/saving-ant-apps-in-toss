/** 절약 카테고리 */
export type CategoryId = "cafe" | "delivery" | "transit" | "store" | "etc";

export interface Category {
  id: CategoryId;
  emoji: string;
  label: string;
  /** 차트·칩에 쓰는 색 */
  color: string;
  /** 1탭 기록의 기본 금액(원). 0이면 직접 입력 */
  quickAmount: number;
}

export const CATEGORIES: Category[] = [
  { id: "cafe", emoji: "☕", label: "카페", color: "#F59E0B", quickAmount: 5500 },
  { id: "delivery", emoji: "🍔", label: "배달", color: "#EF4444", quickAmount: 18000 },
  { id: "transit", emoji: "🚕", label: "교통", color: "#3182F6", quickAmount: 8000 },
  { id: "store", emoji: "🏪", label: "편의점", color: "#10B981", quickAmount: 3500 },
  { id: "etc", emoji: "✍️", label: "기타", color: "#8B5CF6", quickAmount: 0 },
];

export function categoryById(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

/** 홈 화면 1탭 기록 버튼 (기타는 '+ 직접 입력'으로 안내해요) */
export function quickCategories(): Category[] {
  return CATEGORIES.filter((c) => c.id !== "etc");
}

/** 절약 기록 한 건 */
export interface SavingRecord {
  id: string;
  /** 로컬 날짜 YYYY-MM-DD */
  date: string;
  /** 기록한 시각(ms) */
  at: number;
  categoryId: CategoryId;
  /** 아낀 금액(원) */
  amount: number;
  memo: string;
}

export type Difficulty = "easy" | "normal" | "hard";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "쉬움",
  normal: "보통",
  hard: "도전",
};

/** 난이도별 하루 보상 개미 포인트 */
export const POINTS_PER_DAY: Record<Difficulty, number> = {
  easy: 100,
  normal: 150,
  hard: 200,
};

/** 챌린지 기본 목록 */
export interface ChallengeTemplate {
  id: string;
  emoji: string;
  title: string;
  /** 목록에 보여 주는 짧은 설명 */
  summary: string;
  categoryId: CategoryId;
  difficulty: Difficulty;
  /** 하루 예상 절약액(원) */
  dailyAmount: number;
}

export const CHALLENGE_TEMPLATES: ChallengeTemplate[] = [
  { id: "cafe", emoji: "☕", title: "카페 참기", summary: "커피 대신 집에서 한 잔", categoryId: "cafe", difficulty: "easy", dailyAmount: 5500 },
  { id: "delivery", emoji: "🍔", title: "배달음식 줄이기", summary: "배달 대신 집밥·도시락", categoryId: "delivery", difficulty: "normal", dailyAmount: 12000 },
  { id: "transit", emoji: "🚕", title: "택시 대신 대중교통", summary: "급할 때만 택시 타기", categoryId: "transit", difficulty: "hard", dailyAmount: 8000 },
  { id: "store", emoji: "🏪", title: "편의점 참기", summary: "지나가며 사는 간식 참기", categoryId: "store", difficulty: "easy", dailyAmount: 3500 },
];

/** 진행 중인 챌린지 */
export interface ActiveChallenge {
  id: string;
  /** 기본 목록 id 또는 "custom" */
  templateId: string;
  title: string;
  emoji: string;
  categoryId: CategoryId;
  difficulty: Difficulty;
  /** 도전 기간(일). 1~30 */
  days: number;
  /** 하루 예상 절약액(원) */
  dailyAmount: number;
  /** 시작일 YYYY-MM-DD */
  startDate: string;
  /** '오늘 성공 체크'한 날짜들 (YYYY-MM-DD, 중복 없음) */
  checkedDates: string[];
}

/** 완료한 챌린지 기록 */
export interface CompletedChallenge {
  id: string;
  title: string;
  emoji: string;
  days: number;
  /** 성공 체크한 날 수 (예전 저장분에는 없을 수 있어요) */
  checkedDays?: number;
  /** 완료 시 받은 개미 포인트 */
  points: number;
  /** 완료 시점의 예상 절약액(원) */
  expectedSaved: number;
  completedAt: number;
}

/** 개미 포인트 적립 내역 한 건 */
export interface PointEntry {
  id: string;
  at: number;
  amount: number;
  reason: string;
}

/** localStorage에 저장하는 앱 전체 상태 */
export interface AppState {
  version: 2;
  /** 이번 달 절약 목표(원) */
  monthlyGoal: number;
  records: SavingRecord[];
  activeChallenge: ActiveChallenge | null;
  completedChallenges: CompletedChallenge[];
  pointEntries: PointEntry[];
  /** 챌린지 리마인드: 앱을 열었을 때 오늘 체크를 안내할지 */
  reminderEnabled: boolean;
}

export const DEFAULT_MONTHLY_GOAL = 150_000;
export const MIN_CHALLENGE_DAYS = 1;
export const MAX_CHALLENGE_DAYS = 30;

export function createInitialState(): AppState {
  return {
    version: 2,
    monthlyGoal: DEFAULT_MONTHLY_GOAL,
    records: [],
    activeChallenge: null,
    completedChallenges: [],
    pointEntries: [],
    reminderEnabled: false,
  };
}
