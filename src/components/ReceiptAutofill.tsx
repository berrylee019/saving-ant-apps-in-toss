import { useCallback, useEffect, useRef, useState } from "react";
import { categoryById, type CategoryId } from "../domain/types";
import { formatNumber, formatWon } from "../lib/format";
import { trackEvent } from "../analytics/tossGrowth";
import { devicePicker, PickerError, type ImagePicker } from "../lib/receipt/picker";
import { OcrError, recognizeReceipt, tesseractEngine, type OcrEngine } from "../lib/receipt/ocr";
import { parseReceiptText, type ParsedReceipt } from "../lib/receipt/parse";

/**
 * 영수증 자동 채움 영역
 *
 * 직접 입력 화면 **맨 위**에 붙어서, 사용자가 금액과 카테고리를 일일이 입력하지 않아도 되게 해요.
 *  1) 영수증·결제 사진 → 앱 안에서 글자 인식(OCR) → 금액·카테고리·메모 자동 채움
 *  2) 결제 문자 붙여넣기 → 같은 파서로 자동 채움 (사진 인식이 안 되는 환경에서도 OK)
 *  3) 자주 쓰는 항목 1탭 → 미리 정한 금액·카테고리로 채움
 * 어떤 경로든 채워진 값은 아래 입력칸에 들어가고, 사용자는 **확인하고 틀린 부분만 고쳐** 저장해요.
 */

export interface AutofillValues {
  amount?: number;
  categoryId?: CategoryId;
  memo?: string;
}

export type AutofillSource = "photo" | "text" | "preset";

export interface AutofillFill {
  values: AutofillValues;
  source: AutofillSource;
  /** 사진·글자에서 금액을 어떻게 찾았는지 */
  amountSource?: ParsedReceipt["amountSource"];
}

interface ReceiptAutofillProps {
  onFill: (fill: AutofillFill) => void;
  /** 테스트용 주입 (기본은 실제 OCR 엔진·기기 사진 선택기) */
  engine?: OcrEngine;
  picker?: ImagePicker;
}

type Stage = "idle" | "recognizing" | "done" | "failed";

interface StatusState {
  stage: Stage;
  message: string;
  tone: "info" | "success" | "warn" | "error";
}

const INITIAL_STATUS: StatusState = {
  stage: "idle",
  message: "영수증이나 결제 사진을 올려 주세요. 금액과 카테고리를 채워 드려요.",
  tone: "info",
};

/** 자주 쓰는 절약 항목 (1탭으로 카테고리·금액·메모를 채워요) */
const PRESETS: Array<{ categoryId: CategoryId; label: string; memo: string; amount: number }> = [
  { categoryId: "cafe", label: "커피", memo: "커피 대신 집에서", amount: 5_500 },
  { categoryId: "delivery", label: "배달", memo: "배달 대신 집밥", amount: 18_000 },
  { categoryId: "transit", label: "택시", memo: "택시 대신 대중교통", amount: 8_000 },
  { categoryId: "store", label: "편의점", memo: "편의점 간식 참기", amount: 3_500 },
];

export function ReceiptAutofill({ onFill, engine = tesseractEngine, picker = devicePicker }: ReceiptAutofillProps) {
  const [status, setStatus] = useState<StatusState>(INITIAL_STATUS);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const applyParsed = useCallback(
    (parsed: ParsedReceipt, source: AutofillSource) => {
      const category = categoryById(parsed.categoryId);
      if (parsed.amount <= 0) {
        setStatus({
          stage: "failed",
          message:
            source === "photo"
              ? "사진에서 금액을 찾지 못했어요. 결제 문자를 붙여넣거나 아래에 직접 입력해 주세요."
              : "글자에서 금액을 찾지 못했어요. 아래에 직접 입력해 주세요.",
          tone: "warn",
        });
        trackEvent("receipt_autofill", { source, result: "no_amount" });
        return;
      }

      onFill({
        values: {
          amount: parsed.amount,
          categoryId: parsed.categoryId,
          memo: parsed.memo || undefined,
        },
        source,
        amountSource: parsed.amountSource,
      });

      const found =
        source === "photo"
          ? `영수증에서 ${formatWon(parsed.amount)}을 찾았어요${parsed.categoryId !== "etc" ? ` · 카테고리 ${category.label}` : ""}`
          : `붙여넣은 글자에서 ${formatWon(parsed.amount)}을 찾았어요${parsed.categoryId !== "etc" ? ` · 카테고리 ${category.label}` : ""}`;
      const hint =
        parsed.amountSource === "keyword"
          ? " 확인하고 틀린 부분만 고쳐 주세요."
          : " 합계 표시가 없어 가장 큰 금액으로 채웠어요. 실제 결제 금액인지 확인해 주세요.";

      setStatus({ stage: "done", message: `${found}.${hint}`, tone: "success" });
      trackEvent("receipt_autofill", { source, result: "filled", amount_source: parsed.amountSource });
    },
    [onFill],
  );

  const scan = useCallback(
    async (source: "camera" | "album") => {
      if (busy) return;
      setBusy(true);
      setStatus({ stage: "recognizing", message: "사진을 고르는 중이에요…", tone: "info" });
      setProgress(0);

      try {
        const dataUri = await picker.pick(source);
        if (!alive.current) return;
        if (!dataUri) {
          setStatus(INITIAL_STATUS);
          return;
        }
        setPreview(dataUri);
        setStatus({ stage: "recognizing", message: "영수증을 읽는 중이에요…", tone: "info" });

        const text = await recognizeReceipt(dataUri, (next) => {
          if (!alive.current) return;
          setProgress(next.ratio);
          setStatus({ stage: "recognizing", message: `${next.label}… ${Math.round(next.ratio * 100)}%`, tone: "info" });
        }, engine);

        if (!alive.current) return;
        applyParsed(parseReceiptText(text), "photo");
      } catch (error) {
        if (!alive.current) return;
        if (error instanceof PickerError) {
          setStatus({
            stage: "failed",
            message:
              error.reason === "denied"
                ? "사진 접근 권한이 없어요. 권한을 허용하시거나 결제 문자를 붙여넣어 주세요."
                : "사진을 가져오지 못했어요. 결제 문자를 붙여넣거나 직접 입력해 주세요.",
            tone: "error",
          });
        } else if (error instanceof OcrError) {
          setStatus({
            stage: "failed",
            message:
              error.reason === "timeout"
                ? "사진 읽기가 오래 걸려 멈췄어요. 결제 문자를 붙여넣거나 직접 입력해 주세요."
                : "이 기기에서는 사진 글자 인식을 쓰기 어려워요. 결제 문자를 붙여넣거나 직접 입력해 주세요.",
            tone: "error",
          });
        } else {
          setStatus({
            stage: "failed",
            message: "사진을 읽지 못했어요. 결제 문자를 붙여넣거나 직접 입력해 주세요.",
            tone: "error",
          });
        }
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [applyParsed, busy, engine, picker],
  );

  const fillFromText = () => {
    const parsed = parseReceiptText(pasteText);
    applyParsed(parsed, "text");
  };

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    onFill({
      values: { amount: preset.amount, categoryId: preset.categoryId, memo: preset.memo },
      source: "preset",
      amountSource: "keyword",
    });
    setStatus({
      stage: "done",
      message: `'${preset.memo}' 항목으로 ${formatWon(preset.amount)}을 채웠어요. 다르면 고쳐 주세요.`,
      tone: "success",
    });
    trackEvent("receipt_autofill", { source: "preset", result: "filled" });
  };

  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <section className="autofill" aria-label="영수증으로 자동 채우기">
      <div className="autofill-head">
        <span className="autofill-badge">영수증으로 자동 채우기</span>
        <p className="autofill-desc">
          영수증·결제 사진을 올리면 <b>아낀 금액과 카테고리</b>를 채워 드려요. 채워진 값을 확인하고 틀린 부분만 고쳐 저장하세요.
        </p>
      </div>

      <div className="autofill-actions">
        <button type="button" className="btn btn-primary btn-small" onClick={() => void scan("camera")} disabled={busy}>
          📷 사진 찍기
        </button>
        <button type="button" className="btn btn-soft btn-small" onClick={() => void scan("album")} disabled={busy}>
          🖼 앨범에서 고르기
        </button>
      </div>

      {preview && <img className="autofill-preview" src={preview} alt="올린 영수증 사진" />}

      {status.stage === "recognizing" && (
        <div className="autofill-progress" role="status" aria-live="polite">
          <div className="autofill-track" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>
          <p>{status.message}</p>
        </div>
      )}

      {status.stage !== "recognizing" && (
        <p className={`autofill-status ${status.tone}`} role="status" aria-live="polite">
          {status.message}
        </p>
      )}

      <details className="autofill-paste">
        <summary>결제 문자·영수증 글자 붙여넣기</summary>
        <textarea
          className="autofill-textarea"
          rows={3}
          value={pasteText}
          onChange={(event) => setPasteText(event.target.value)}
          placeholder="예: NH농협카드 승인 12,000원 스타벅스 12/17 14:21"
          aria-label="결제 문자 붙여넣기"
        />
        <button type="button" className="btn btn-soft btn-small" onClick={fillFromText} disabled={pasteText.trim().length === 0}>
          글자에서 채우기
        </button>
      </details>

      <div className="autofill-presets">
        <span className="field-label">자주 쓰는 항목 (1탭 채우기)</span>
        <div className="chip-row">
          {PRESETS.map((preset) => (
            <button key={preset.categoryId} type="button" className="chip" onClick={() => applyPreset(preset)}>
              <span aria-hidden="true">{categoryById(preset.categoryId).emoji}</span> {preset.label}{" "}
              {formatNumber(preset.amount)}원
            </button>
          ))}
        </div>
      </div>

      <p className="autofill-privacy">사진은 기기 안에서만 읽고 저장하지 않아요.</p>
    </section>
  );
}

