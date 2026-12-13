/**
 * 앱인토스 인앱 광고 설정 (광고 그룹 ID를 관리하는 단일 지점)
 *
 * 앱인토스 콘솔(광고)에서 발급받은 **라이브 광고 그룹 ID**를 기본값으로 넣어 두었어요.
 *   배너   ait.v2.live.1a5a34eeef144339
 *   전면형 ait.v2.live.c06cba8e08e747c1
 *
 * 다른 ID로 빌드해야 할 때는 `.env.local`에 VITE_TOSS_BANNER_AD_GROUP_ID /
 * VITE_TOSS_INTERSTITIAL_AD_GROUP_ID를 넣으면 그 값이 기본값보다 우선해요.
 * 배포(심사)용 번들에는 라이브 ID만 들어가야 해요.
 */

type AdEnv = Record<string, string | undefined>;

function readEnv(): AdEnv {
  try {
    return (import.meta as ImportMeta & { env?: AdEnv }).env ?? {};
  } catch {
    return {};
  }
}

function readValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/** 앱인토스 콘솔에서 발급받은 라이브 광고 그룹 ID (기본값) */
export const LIVE_AD_GROUP_IDS = {
  banner: "ait.v2.live.1a5a34eeef144339",
  interstitial: "ait.v2.live.c06cba8e08e747c1",
} as const;

/** 라이브 광고 그룹 ID 접두사 */
export const LIVE_AD_GROUP_ID_PREFIX = "ait.v2.live.";

const env = readEnv();

export const AD_GROUP_IDS = {
  banner: readValue(env.VITE_TOSS_BANNER_AD_GROUP_ID) ?? LIVE_AD_GROUP_IDS.banner,
  interstitial: readValue(env.VITE_TOSS_INTERSTITIAL_AD_GROUP_ID) ?? LIVE_AD_GROUP_IDS.interstitial,
} as const;

/** 콘솔에서 발급한 라이브 광고 그룹 ID 형태인지 (설정 화면 안내 문구에 써요) */
export function isLiveAdGroupId(id: string): boolean {
  return id.startsWith(LIVE_AD_GROUP_ID_PREFIX);
}

/** 배너·전면 광고 모두 라이브 ID로 동작 중인지 */
export const USING_LIVE_AD_GROUP_IDS =
  isLiveAdGroupId(AD_GROUP_IDS.banner) && isLiveAdGroupId(AD_GROUP_IDS.interstitial);

/** 전면 광고를 다시 노출하기까지의 최소 간격 — 같은 사람에게 너무 자주 보여 주지 않도록 3분 */
export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000;

/** 배너를 붙인 뒤 이 시간 동안 아무 이벤트도 오지 않으면 빈 영역을 숨겨요. */
export const BANNER_RENDER_TIMEOUT_MS = 10 * 1000;

/** 광고 재고 부족 (일시적) */
export const AD_ERROR_NO_FILL = 1003;

/** 광고가 제한된 지면 (운영 정책상 송출 불가 → 광고 영역을 숨기고 다시 시도하지 않아요) */
export const AD_ERROR_LIMITED_PLACEMENT = 1005;

/** 배너 컨테이너 표준 높이 (앱인토스 가이드: 고정형 102px) */
export const BANNER_SLOT_HEIGHT = 102;

/** SDK가 던진 에러에서 앱인토스 광고 에러 코드만 뽑아요. 없으면 undefined */
export function readAdErrorCode(error: unknown): number | undefined {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "number") return code;
  }
  return undefined;
}

/** 전면 광고 사전 안내 문구 (심사 필수) */
export const INTERSTITIAL_NOTICE = "완료하면 짧은 광고가 표시될 수 있어요.";
export const INTERSTITIAL_BADGE = "광고 안내";
