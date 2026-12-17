/**
 * 영수증 OCR 에셋을 public/tesseract/ 로 복사·내려받기 해요.
 *
 * 왜 필요한가요?
 * - 앱인토스 미니앱은 외부 CDN 호출이 막히거나 느릴 수 있어서, OCR(글자 인식)에 필요한
 *   파일을 **앱 번들 안에** 넣어 두고 상대 경로로 불러와요. (외부 API 키·유료 서버 없이 동작)
 * - 원본은 npm 패키지(tesseract.js / tesseract.js-core)와 학습 데이터(kor)예요.
 *
 * 실행: npm run sync:tesseract   (npm install 뒤 한 번)
 * 결과물(public/tesseract/**)은 저장소에 함께 커밋해 두어, 클론만 해도 바로 빌드되게 해요.
 */
import { copyFile, mkdir, stat, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const out = resolve(root, "public/tesseract");

/**
 * OCR 코어는 **LSTM 전용(SIMD 없음)** 한 개만 넣어요.
 * SIMD 코어는 빠르지만 기기·웹뷰 지원 여부를 타서, "어떤 기기에서도 동작"을 우선했어요. (약 3.7MB)
 */
const CORE_FILES = ["tesseract-core-lstm.wasm.js"];

/** 한국어 학습 데이터 — 한글 상호명·금액을 함께 읽어요 (best_int = 정확도 우선 정수 모델) */
const LANG_URL = "https://cdn.jsdelivr.net/npm/@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz";

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(resolve(out, "core"), { recursive: true });
  await mkdir(resolve(out, "lang"), { recursive: true });

  const jsDist = resolve(root, "node_modules/tesseract.js/dist");
  const coreDist = resolve(root, "node_modules/tesseract.js-core");

  await copyFile(resolve(jsDist, "tesseract.min.js"), resolve(out, "tesseract.min.js"));
  await copyFile(resolve(jsDist, "worker.min.js"), resolve(out, "worker.min.js"));
  console.log("· tesseract.min.js, worker.min.js 복사");

  for (const file of CORE_FILES) {
    await copyFile(resolve(coreDist, file), resolve(out, "core", file));
    console.log(`· core/${file} 복사`);
  }

  const langPath = resolve(out, "lang/kor.traineddata.gz");
  if (await exists(langPath)) {
    console.log("· lang/kor.traineddata.gz 이미 있음 (내려받기 건너뜀)");
  } else {
    const res = await fetch(LANG_URL);
    if (!res.ok || !res.body) throw new Error(`학습 데이터 내려받기 실패: ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(langPath));
    console.log(`· lang/kor.traineddata.gz 내려받음 (${res.headers.get("content-length")} bytes)`);
  }

  // 출처·라이선스 표기 (tesseract.js Apache-2.0, 학습 데이터 Apache-2.0)
  await writeFile(
    resolve(out, "README.md"),
    [
      "# 영수증 OCR 에셋",
      "",
      "앱 안에서 영수증 사진을 글자 인식(OCR)할 때 쓰는 파일이에요. 외부 API·유료 서버 없이 동작하게 하려고",
      "앱 번들에 함께 넣었어요. `npm run sync:tesseract` 로 다시 만들 수 있어요.",
      "",
      "| 파일 | 무엇 | 출처 |",
      "| --- | --- | --- |",
      "| `tesseract.min.js`, `worker.min.js` | OCR 엔진(tesseract.js v7) | https://github.com/naptha/tesseract.js (Apache-2.0) |",
      "| `core/*.wasm.js` | OCR 코어(기기 SIMD 지원에 따라 골라 씀) | https://github.com/naptha/tesseract.js-core (Apache-2.0) |",
      "| `lang/kor.traineddata.gz` | 한국어 학습 데이터 | https://github.com/tesseract-ocr/tessdata (Apache-2.0) |",
      "",
      "사용자 사진은 기기 안에서만 처리하고, 서버로 보내지 않아요.",
      "",
    ].join("\n"),
  );
  console.log("완료: public/tesseract/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
