# 티끌모아 (saving-ant)

앱인토스 비게임 **생활 > 편의 > 도구** 절약 챌린지 앱이에요. 계좌 연동 없이, 아낀 지출을 직접 기록하고 짧은 챌린지로 습관을 만드는 무료 도구예요.

- `appName`: `saving-ant`
- 프레임워크: React 19 + TypeScript + Vite 6 + `@apps-in-toss/web-framework ^3.13.0`
- 인앱결제 없음 · 모든 데이터는 기기 `localStorage`에만 저장
- 광고: 하단 배너(탭 바 위) + 챌린지 완료 시 전면형(3분 쿨다운, 사전 안내 문구·배지 포함)

## 화면

| 탭 | 내용 |
| --- | --- |
| 🏠 홈 | 이번 달 절약 목표 도넛(달성률·남은 금액), 오늘 아낀 지출 1탭 기록(카페·배달·교통·편의점·직접 입력), **영수증 사진으로 자동 채우기**, 카테고리별 절약, 최근 기록 삭제·되돌리기, 진행 중 챌린지 요약 |
| 🎯 챌린지 | 이번 달 카테고리 요약, 챌린지 목록(쉬움·보통·도전)과 나만의 챌린지, 바텀시트에서 기간(1·3·5·7일·직접 입력 1~30일) 선택, 예상 절약 목표·보상 포인트 안내, 진행률·오늘 성공 체크·완료 |
| 🎁 리워드 | 누적 개미 포인트, 개미 등급(알개미 → 일개미 → 부지런한 개미 → 저축왕 여왕개미), 달성 배지 10종, 적립 히스토리, 완료한 챌린지 |
| ⚙️ 설정 | 이번 달 목표 금액, 챌린지 리마인드 토글과 미리보기(앱을 열었을 때만 안내), 기록 초기화(확인 창), 앱 정보·데이터 저장 안내 |

### 실제로 동작하지 않는 요소는 넣지 않았어요

- 샘플/체험 데이터, 계좌 연동(오픈뱅킹) 대기 화면, 알림 신청 폼, 쿠폰·포인트 교환 같은 미지급 리워드가 없어요.
- 개미 포인트·등급·배지는 앱 안에서만 쓰는 성취 기록이며, 현금·쿠폰으로 바꿀 수 없다고 화면에 적어 두었어요.
- 리마인드는 휴대폰 푸시가 아니라 **앱을 열었을 때 홈에 뜨는 안내 카드**예요(설정에 명시).

## 영수증 사진으로 자동 채우기 (직접 입력 화면)

직접 입력 화면 맨 위에서 **금액·카테고리**를 자동으로 채워, 사용자가 일일이 입력하지 않아도 되게 했어요.

1. **영수증·결제 사진** → 카메라/앨범에서 고르면 앱 안에서 글자 인식(OCR) → 금액·카테고리·메모 자동 채움
2. **결제 문자·영수증 글자 붙여넣기** → 같은 파서로 자동 채움 (사진 인식이 안 되는 기기에서도 OK)
3. **자주 쓰는 항목 1탭** (커피·배달·택시·편의점) → 카테고리·금액·메모 한 번에 채움

채워진 값은 아래 입력칸에 그대로 들어가고, 사용자는 **확인하고 틀린 부분만 고쳐** 저장해요. 인식이 실패해도 안내만 하고 직접 입력은 그대로 됩니다.

- OCR은 `tesseract.js` + 한국어 학습 데이터를 **앱 번들에 넣어** 외부 API 키·유료 서버·사진 업로드 없이 동작해요 (`public/tesseract/`, 약 5.6MB).
- 금액은 영수증의 `결제금액·승인금액·합계` 라벨을 우선하고, 없으면 가장 그럴듯한 금액으로 채운 뒤 “확인해 달라”고 안내해요. 부가세·누적·승인번호·날짜는 금액에서 제외해요.
- 카테고리는 상호명 사전(브랜드 90여 개 + 업종 낱말)으로 고르고, OCR이 `GS25`를 `6525`로 읽는 경우까지 패턴으로 잡아요.
- 사진은 기기 안에서만 읽고 저장·전송하지 않아요. OCR 전체 제한 시간은 45초예요.
- 에셋을 다시 받으려면: `npm run sync:tesseract` (자세한 출처는 `public/tesseract/README.md`)
- 사진 없이 글자만으로 점검: `node scripts/ocr-smoke.mjs 사진.png` · 실제 OCR 통합 테스트: `OCR_SMOKE=1 npx vitest run test/receiptOcr.real.test.ts`

## 광고 설정

광고 그룹 ID는 `src/ads/adConfig.ts` 한 곳에서 관리해요. 콘솔에서 발급받은 라이브 ID를 기본값으로 넣어 두었어요.

```ts
LIVE_AD_GROUP_IDS = {
  banner: "ait.v2.live.1a5a34eeef144339",
  interstitial: "ait.v2.live.c06cba8e08e747c1",
}
```

다른 ID로 빌드해야 할 때만 `.env.local`에 아래를 넣으세요. 값이 있으면 기본값보다 우선해요.

```
VITE_TOSS_BANNER_AD_GROUP_ID=ait.v2.live.1a5a34eeef144339
VITE_TOSS_INTERSTITIAL_AD_GROUP_ID=ait.v2.live.c06cba8e08e747c1
```

- 배너: 탭 바 바로 위 고정 슬롯(102px). 미지원·재고 없음(1003)·제한 지면(1005)·초기화 실패·10초 타임아웃이면 영역을 숨겨 빈 박스가 남지 않아요.
- 전면: `완료하고 포인트 받기` 버튼에서만 시도하며, 버튼 위 문구(`[광고 안내] 완료하면 짧은 광고가 표시될 수 있어요.`)와 버튼 안 배지(`광고 안내`)를 항상 함께 보여 줘요. 3분 쿨다운, `1005`는 세션 동안 재시도 안 함, `1003`은 쿨다운 후 재시도. 광고가 실패해도 포인트 적립은 그대로 진행돼요.

## 명령

```bash
npm install
npm run sync:tesseract  # 영수증 OCR 에셋(public/tesseract) 준비 — 저장소에 포함되어 있어 보통은 생략
npm run dev        # 브라우저 개발 모드 (앱인토스 SDK 모킹)
npm test           # vitest (도메인 + 화면 흐름 + 영수증 파서)
npm run typecheck  # tsc --noEmit
npm run build      # vite build && ait build → saving-ant.ait
npm run deploy     # ait deploy (콘솔 배포)
```

## 구조

```
src/
  domain/     types, savings(기록·합계·도넛), challenges(기간·체크·완료), rewards(포인트·등급·배지)
  lib/receipt/ 영수증 파서(parse·keywords) · OCR 엔진(ocr) · 사진 선택기(picker)
  state/      localStorage 저장/복원 훅
  ads/        adConfig, bannerSdk, interstitialGate, useFullScreenAd
  components/ AdBanner, Donut, Sheet/ConfirmDialog, TabBar, Toast, ReceiptAutofill
  pages/      Home, Challenges, Rewards, Settings
public/tesseract/  OCR 엔진·코어·한국어 학습 데이터 (번들 포함)
test/         savings · challenges · rewards · ads · app.ui · receiptParse · receiptAutofill
```

## 데이터·개인정보

- 절약 기록·챌린지·포인트는 기기 브라우저 저장소(`saving-ant:state:v2`)에만 저장되고 서버로 보내지 않아요. 앱을 지우면 함께 사라지고, 초기화는 되돌릴 수 없어요.
- 권한은 영수증 사진을 고를 때만 써요(`camera`, `photos(read)`). 사진은 기기 안에서 글자만 읽고 저장·전송하지 않아요.
