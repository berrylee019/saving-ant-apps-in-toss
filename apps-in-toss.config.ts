import { defineConfig } from "@apps-in-toss/web-framework/config";

/**
 * 앱인토스 SDK 3.x 설정 (appName: saving-ant)
 *
 * - appName은 앱인토스 콘솔에 등록한 값과 글자 하나까지 같아야 해요.
 * - 브랜드 색·아이콘은 콘솔에서 관리하고, 여기서는 primaryColor만 맞춰 둬요.
 * - webBundleDir는 Vite 빌드 결과물 폴더(dist)예요.
 */
export default defineConfig({
  appName: "saving-ant",
  webBundleDir: "dist",
  webView: {
    bounces: false,
    pullToRefreshEnabled: false,
    overScrollMode: "content",
  },
  // 탭으로 오가는 앱이라 뒤로가기 버튼 없이 제목만 보여 줘요.
  navigationBar: {
    withBackButton: false,
    withHomeButton: false,
    withTitle: true,
    transparentBackground: false,
    theme: "light",
  },
  // 영수증 사진으로 자동 채우기를 할 때만 카메라·앨범을 써요. (권한은 그때 한 번 묻습니다)
  permissions: [
    { name: "camera", access: "access" },
    { name: "photos", access: "read" },
  ],
  brand: {
    primaryColor: "#3182F6",
  },
});
