import { trackEvent } from "../../analytics/tossGrowth";

/**
 * 영수증 사진 → 글자(OCR)
 *
 * - **앱 안에서만** 처리해요. 외부 API 키도, 유료 서버도, 사진 업로드도 없어요.
 * - 엔진(tesseract.js)과 한국어 학습 데이터는 `public/tesseract/` 에 넣어 번들과 함께 배포해요.
 *   (앱인토스는 외부 CDN 호출이 막힐 수 있어서 상대 경로로만 불러와요)
 * - 느리거나 실패해도 앱은 멈추지 않아요. 화면에서는 "직접 입력 / 결제 문자 붙여넣기"로 계속할 수 있어요.
 */

/** 인식 진행 상황 (화면 안내용) */
export interface OcrProgress {
  /** 0~1 */
  ratio: number;
  /** 예: "글자 인식 중" */
  label: string;
}

/** 테스트에서는 이 인터페이스를 가짜로 바꿔 끼워요. */
export interface OcrEngine {
  recognize(dataUri: string, onProgress?: (progress: OcrProgress) => void): Promise<string>;
}

export type OcrFailure = "unsupported" | "timeout" | "error";

export class OcrError extends Error {
  reason: OcrFailure;
  constructor(reason: OcrFailure, message: string) {
    super(message);
    this.reason = reason;
    this.name = "OcrError";
  }
}

interface TesseractWorker {
  setParameters(params: Record<string, string>): Promise<unknown>;
  recognize(image: string): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<unknown>;
}

interface TesseractGlobal {
  createWorker(
    langs?: string,
    oem?: number,
    options?: Record<string, unknown>,
    config?: Record<string, string>,
  ): Promise<TesseractWorker>;
}

declare global {
  interface Window {
    Tesseract?: TesseractGlobal;
  }
}

/** OCR 엔진 스크립트 경로 (번들 안 상대 경로) */
const SCRIPT_PATH = "tesseract/tesseract.min.js";
const WORKER_PATH = "tesseract/worker.min.js";
/** 기기 호환성을 위해 SIMD 없는 코어를 써요 (어떤 웹뷰에서도 동작) */
const CORE_PATH = "tesseract/core/tesseract-core-lstm.wasm.js";
const LANG_PATH = "tesseract/lang";

/** OCR 전체 제한 시간 — 이보다 오래 걸리면 안내와 함께 직접 입력으로 돌려보내요. */
const OCR_TIMEOUT_MS = 45_000;
const SCRIPT_TIMEOUT_MS = 20_000;

let scriptLoader: Promise<TesseractGlobal> | null = null;

function absoluteUrl(path: string): string {
  const base = typeof document !== "undefined" ? document.baseURI : "http://localhost/";
  try {
    return new URL(path, base).href;
  } catch {
    return path;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** 엔진 스크립트를 한 번만 불러와요. (실패하면 다음 시도에서 다시 시도) */
export function loadTesseract(): Promise<TesseractGlobal> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new OcrError("unsupported", "브라우저 환경이 아니에요"));
  }
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (scriptLoader) return scriptLoader;

  scriptLoader = new Promise<TesseractGlobal>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = absoluteUrl(SCRIPT_PATH);
    script.async = true;
    const timer = setTimeout(() => {
      scriptLoader = null;
      reject(new OcrError("timeout", "글자 인식 준비가 늦어지고 있어요"));
    }, SCRIPT_TIMEOUT_MS);

    script.onload = () => {
      clearTimeout(timer);
      if (window.Tesseract) resolve(window.Tesseract);
      else {
        scriptLoader = null;
        reject(new OcrError("error", "글자 인식 엔진을 불러오지 못했어요"));
      }
    };
    script.onerror = () => {
      clearTimeout(timer);
      scriptLoader = null;
      reject(new OcrError("error", "글자 인식 엔진을 불러오지 못했어요"));
    };
    document.head.appendChild(script);
  });

  return scriptLoader;
}

/**
 * 사진을 인식하기 좋게 줄이고 대비를 올려요.
 * (휴대폰 사진은 커서 그대로 넣으면 오래 걸리므로 폭 1400px 로 줄여요)
 */
export async function prepareImageForOcr(dataUri: string, maxWidth = 1400): Promise<string> {
  if (typeof document === "undefined") return dataUri;
  try {
    const image = await loadImage(dataUri);
    const scale = Math.min(1, maxWidth / (image.naturalWidth || maxWidth));
    const width = Math.max(1, Math.round((image.naturalWidth || maxWidth) * scale));
    const height = Math.max(1, Math.round((image.naturalHeight || maxWidth) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return dataUri;

    context.drawImage(image, 0, 0, width, height);

    const { data } = context.getImageData(0, 0, width, height);
    // 흑백 + 대비 늘리기 (영수증 사진은 회색 바탕에 검은 글씨라 대비가 중요해요)
    let min = 255;
    let max = 0;
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const value = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      gray[p] = value;
      if (value < min) min = value;
      if (value > max) max = value;
    }
    const spread = Math.max(1, max - min);
    for (let p = 0; p < gray.length; p += 1) {
      const stretched = Math.max(0, Math.min(255, ((gray[p] - min) / spread) * 255));
      const i = p * 4;
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    }
    context.putImageData(new ImageData(data, width, height), 0, 0);

    return canvas.toDataURL("image/jpeg", 0.92);
  } catch {
    // 그림 처리를 못 하는 환경(테스트 등)에서는 원본 그대로 시도해요.
    return dataUri;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image load failed"));
    image.src = src;
  });
}

function ratioFor(status: string, progress: number): OcrProgress {
  if (status.includes("loading tesseract core")) return { ratio: 0.08, label: "글자 인식 엔진 준비 중" };
  if (status.includes("initializing tesseract")) return { ratio: 0.16, label: "글자 인식 엔진 준비 중" };
  if (status.includes("loading language")) return { ratio: 0.3, label: "한국어 글자 데이터 준비 중" };
  if (status.includes("initializing api")) return { ratio: 0.45, label: "영수증 읽는 중" };
  if (status.includes("recognizing text")) return { ratio: 0.5 + Math.min(0.49, progress * 0.49), label: "영수증 읽는 중" };
  return { ratio: 0.2 + Math.min(0.3, progress * 0.3), label: "영수증 읽는 중" };
}

/** 실제 엔진 (tesseract.js) — 사진 글자를 읽어요 */
export const tesseractEngine: OcrEngine = {
  async recognize(dataUri, onProgress) {
    const Tesseract = await loadTesseract();
    onProgress?.({ ratio: 0.05, label: "글자 인식 엔진 준비 중" });

    const worker = await Tesseract.createWorker("kor", 1, {
      workerPath: absoluteUrl(WORKER_PATH),
      corePath: absoluteUrl(CORE_PATH),
      langPath: absoluteUrl(LANG_PATH),
      gzip: true,
      // blob 워커 대신 같은 출처의 워커 파일을 바로 써요 (웹뷰 CSP 가 blob: 을 막는 경우가 있어요)
      workerBlobURL: false,
      logger: (message: { status?: string; progress?: number }) => {
        onProgress?.(ratioFor(String(message?.status ?? ""), Number(message?.progress ?? 0)));
      },
    });

    try {
      await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
      const prepared = await prepareImageForOcr(dataUri);
      onProgress?.({ ratio: 0.5, label: "영수증 읽는 중" });
      const { data } = await withTimeout(
        worker.recognize(prepared),
        OCR_TIMEOUT_MS,
        () => new OcrError("timeout", "영수증 읽기가 오래 걸려요"),
      );
      return data?.text ?? "";
    } finally {
      try {
        await worker.terminate();
      } catch {
        // 종료 실패는 무시해요 — 화면 흐름은 그대로예요.
      }
    }
  },
};

/** 사진 → 글자. 실패하면 OcrError 로 알려 줘요. */
export async function recognizeReceipt(
  dataUri: string,
  onProgress?: (progress: OcrProgress) => void,
  engine: OcrEngine = tesseractEngine,
): Promise<string> {
  try {
    return await engine.recognize(dataUri, onProgress);
  } catch (error) {
    const reason: OcrFailure = error instanceof OcrError ? error.reason : "error";
    trackEvent("receipt_ocr_failed", { reason });
    throw error instanceof OcrError ? error : new OcrError("error", "영수증을 읽지 못했어요");
  }
}
