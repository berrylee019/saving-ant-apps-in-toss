/**
 * 영수증 OCR 스모크 테스트 (개발용)
 *
 * public/tesseract/ 에 넣어 둔 **앱 번들과 같은 에셋**으로 사진을 읽어,
 * 실제로 금액이 나오는지 확인해요. (앱인토스 밖 Node 환경에서 돌려 보는 용도)
 *
 * 실행: node scripts/ocr-smoke.mjs <이미지> [<이미지> ...]
 *       node scripts/ocr-smoke.mjs --core=tesseract-core-simd-lstm.wasm.js 사진.png
 *
 * 결과 글자는 test/receiptParse.test.ts 의 실제 OCR 케이스에 그대로 넣어 두었어요.
 */
import { readFile } from "node:fs/promises";
import { dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import Tesseract from "tesseract.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const assetDir = resolve(root, "public/tesseract");

const args = process.argv.slice(2);
const coreArg = args.find((a) => a.startsWith("--core="));
const core = coreArg ? coreArg.slice("--core=".length) : "tesseract-core-lstm.wasm.js";
const images = args.filter((a) => !a.startsWith("--core="));

if (images.length === 0) {
  console.error("사용법: node scripts/ocr-smoke.mjs <이미지> [<이미지> ...]");
  process.exit(1);
}

const started = Date.now();
const worker = await Tesseract.createWorker("kor", Tesseract.OEM.LSTM_ONLY, {
  langPath: resolve(assetDir, "lang"),
  corePath: resolve(assetDir, "core", core),
  cachePath: resolve(root, ".cache/tesseract"),
  gzip: true,
  logger: () => {},
});
const initMs = Date.now() - started;
await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });

for (const image of images) {
  const buffer = await readFile(image);
  const t0 = Date.now();
  const { data } = await worker.recognize(buffer);
  console.log(`\n===== ${basename(image)} · ${Date.now() - t0}ms · 신뢰도 ${Math.round(data.confidence)} =====`);
  console.log(data.text.trim());
}

console.log(`\n(초기화 ${initMs}ms, 코어 ${core})`);
await worker.terminate();
