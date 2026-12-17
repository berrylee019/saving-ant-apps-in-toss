import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Tesseract from "tesseract.js";
import { parseReceiptText } from "../src/lib/receipt/parse";

/**
 * 실제 OCR 엔진으로 영수증 사진을 읽는 통합 점검이에요.
 *
 * 앱에 넣어 둔 것과 **같은 에셋**(public/tesseract)을 쓰기 때문에, 엔진·코어·학습 데이터가
 * 실제로 동작하는지 확인할 수 있어요. (Node 환경, 약 2~5초)
 *
 * 기본 테스트 실행에서는 건너뛰고, 필요할 때만 돌려요:
 *   OCR_SMOKE=1 npx vitest run test/receiptOcr.real.test.ts
 */

const here = dirname(fileURLToPath(import.meta.url));
const assetDir = resolve(here, "../public/tesseract");
const fixture = resolve(here, "fixtures/receipt-cafe.png");

describe.skipIf(!process.env.OCR_SMOKE)("실제 OCR 엔진", () => {
  it("영수증 사진 → 글자 → 자동 채움 값(16,000원·카페)까지 이어져요", async () => {
    const worker = await Tesseract.createWorker("kor", Tesseract.OEM.LSTM_ONLY, {
      langPath: resolve(assetDir, "lang"),
      corePath: resolve(assetDir, "core/tesseract-core-lstm.wasm.js"),
      cachePath: resolve(here, "../.cache/tesseract"),
      gzip: true,
      logger: () => {},
    });

    try {
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
      const image = await readFile(fixture);
      const { data } = await worker.recognize(image);

      expect(data.text).toContain("스타벅스");
      const parsed = parseReceiptText(data.text);
      expect(parsed.amount).toBe(16_000);
      expect(parsed.categoryId).toBe("cafe");
      expect(parsed.memo).toContain("스타벅스");
    } finally {
      await worker.terminate();
    }
  }, 60_000);
});
