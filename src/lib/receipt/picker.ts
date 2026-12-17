import { Device, fetchAlbumPhotos, openCamera } from "@apps-in-toss/web-framework";

/**
 * 영수증 사진 고르기
 *
 * 토스 앱 안에서는 SDK(카메라·앨범)를 쓰고, 그 밖(브라우저·개발 서버)에서는
 * 일반 파일 선택 창으로 대신해요. 그래서 어느 환경에서도 화면이 막히지 않아요.
 */

export type PhotoSource = "camera" | "album";

export interface ImagePicker {
  /** 사진을 고르면 data URI, 사용자가 취소하면 null */
  pick(source: PhotoSource): Promise<string | null>;
}

export type PickerFailure = "denied" | "unsupported" | "error";

export class PickerError extends Error {
  reason: PickerFailure;
  constructor(reason: PickerFailure, message: string) {
    super(message);
    this.reason = reason;
    this.name = "PickerError";
  }
}

/** SDK 가 돌려준 값에서 data URI 를 꺼내요 (`{ id, dataUri }`) */
function toDataUri(item: { dataUri?: string } | null | undefined): string | null {
  const uri = item?.dataUri;
  if (!uri) return null;
  if (uri.startsWith("data:")) return uri;
  if (/^[A-Za-z0-9+/=]{64,}$/.test(uri)) return `data:image/jpeg;base64,${uri}`;
  return uri;
}

function errorName(error: unknown): string {
  if (error && typeof error === "object") {
    const candidate = error as { name?: string; code?: string; message?: string };
    return `${candidate.name ?? ""} ${candidate.code ?? ""} ${candidate.message ?? ""}`;
  }
  return String(error ?? "");
}

function isPermissionError(error: unknown): boolean {
  return /permission|denied|권한/i.test(errorName(error));
}

/** 토스 앱 SDK 로 고르기 (실패하면 null 을 돌려주고 브라우저 방식으로 넘어가요) */
async function pickWithSdk(source: PhotoSource): Promise<string | null | undefined> {
  const options = { base64: true, maxWidth: 1600 } as const;

  if (source === "camera") {
    // 1) 최신 Device.openCamera → 2) 예전 openCamera
    for (const call of [() => Device.openCamera(options), () => openCamera(options)]) {
      try {
        const result = await call();
        const uri = toDataUri(result);
        if (uri) return uri;
        return undefined;
      } catch (error) {
        if (isPermissionError(error)) throw new PickerError("denied", "카메라 권한이 필요해요");
        // 지원하지 않는 버전이면 다음 방법을 시도해요.
      }
    }
    return undefined;
  }

  // 앨범: 1) Device.getPhotos → 2) fetchAlbumPhotos → 3) Device.getAlbumItems
  const albumCalls: Array<() => Promise<Array<{ dataUri?: string }>>> = [
    () => Device.getPhotos({ base64: true, maxWidth: 1600, maxCount: 1 }),
    () => fetchAlbumPhotos({ base64: true, maxWidth: 1600, maxCount: 1 }),
    () => Device.getAlbumItems({ base64: true, maxWidth: 1600, maxCount: 1, types: ["PHOTO"] }),
  ];

  for (const call of albumCalls) {
    try {
      const items = await call();
      if (!Array.isArray(items)) return undefined;
      if (items.length === 0) return null; // 사용자가 취소
      const uri = toDataUri(items[0]);
      if (uri) return uri;
    } catch (error) {
      if (isPermissionError(error)) throw new PickerError("denied", "사진 접근 권한이 필요해요");
    }
  }
  return undefined;
}

/** 브라우저 파일 선택 (개발·미리보기용) */
function pickWithFileInput(source: PhotoSource): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new PickerError("unsupported", "사진을 고를 수 없어요"));
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (source === "camera") input.setAttribute("capture", "environment");
    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.setAttribute("aria-hidden", "true");

    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      input.remove();
      reject(error instanceof PickerError ? error : new PickerError("error", "사진을 읽지 못했어요"));
    };

    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => finish(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => fail(new PickerError("error", "사진을 읽지 못했어요"));
      reader.readAsDataURL(file);
    });
    input.addEventListener("cancel", () => finish(null));

    document.body.appendChild(input);
    input.click();
  });
}

export const devicePicker: ImagePicker = {
  async pick(source) {
    const sdkResult = await pickWithSdk(source);
    if (sdkResult !== undefined) return sdkResult;
    return pickWithFileInput(source);
  },
};
