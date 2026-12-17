import { useEffect, useMemo, useState } from "react";
import { Donut } from "../components/Donut";
import { ReceiptAutofill, type AutofillFill } from "../components/ReceiptAutofill";
import { Sheet } from "../components/Sheet";
import { canCheckInToday, challengeProgress, checkInActive } from "../domain/challenges";
import { appendRecord, categoryTotals, createRecord, goalProgress, monthlySaved, recordsOfMonth, removeRecord, restoreRecord } from "../domain/savings";
import { CATEGORIES, categoryById, quickCategories, type AppState, type CategoryId, type SavingRecord } from "../domain/types";
import { dateKey, koreanDate, monthKeyOf, monthLabel } from "../lib/date";
import { formatNumber, formatWon, parseAmount } from "../lib/format";
import { trackEvent, triggerReviewOnce } from "../analytics/tossGrowth";
import type { ImagePicker } from "../lib/receipt/picker";
import type { OcrEngine } from "../lib/receipt/ocr";

/** 절약 금액 구간 — 지표에는 금액 원본 대신 구간만 남겨요. */
function amountBucket(amount: number): string {
  if (amount < 3_000) return "under_3k";
  if (amount < 10_000) return "3k_10k";
  if (amount < 30_000) return "10k_30k";
  if (amount < 100_000) return "30k_100k";
  return "over_100k";
}

interface HomeProps {
  state: AppState;
  now: Date;
  update: (fn: (prev: AppState) => AppState) => void;
  notify: (message: string, undo?: () => void) => void;
  onEditGoal: () => void;
  onOpenChallenges: () => void;
  /** 테스트용 주입 (실제 앱에서는 기본 OCR 엔진·기기 사진 선택기를 써요) */
  entryDeps?: { engine?: OcrEngine; picker?: ImagePicker };
}

export function Home({ state, now, update, notify, onEditGoal, onOpenChallenges, entryDeps }: HomeProps) {
  const month = monthKeyOf(now);
  const saved = monthlySaved(state.records, month);
  const progress = goalProgress(saved, state.monthlyGoal);
  const totals = categoryTotals(state.records, month);
  const recent = useMemo(() => recordsOfMonth(state.records, month).slice(0, 6), [state.records, month]);
  const [manualOpen, setManualOpen] = useState(false);

  /**
   * 절약 기록이 저장된 뒤: 핵심 지표를 남기고, 세션에 한 번만 리뷰를 청해요.
   * (금액 원본·메모 내용은 보내지 않고 구간·입력 경로만 남겨요)
   */
  const recordSaving = (amount: number, entry: "quick" | "manual") => {
    trackEvent("saving_recorded", { amount_bucket: amountBucket(amount), entry });
    void triggerReviewOnce("saving_recorded");
  };

  const quickAdd = (categoryId: CategoryId) => {
    const category = categoryById(categoryId);
    const record = createRecord({ amount: category.quickAmount, categoryId, memo: "" }, now);
    if (!record) return;
    update((prev) => appendRecord(prev, record));
    notify(`${category.emoji} ${category.label} 참기 +${formatWon(record.amount)} 기록했어요`, () =>
      update((prev) => removeRecord(prev, record.id)),
    );
    recordSaving(record.amount, "quick");
  };

  const deleteRecord = (record: SavingRecord) => {
    update((prev) => removeRecord(prev, record.id));
    notify("기록을 삭제했어요", () => update((prev) => restoreRecord(prev, record)));
  };

  const active = state.activeChallenge;
  const activeProgress = active ? challengeProgress(active, now) : null;

  return (
    <div className="page">
      <header className="greeting">
        <p className="greeting-date">{koreanDate(dateKey(now))}</p>
        <h1>
          안녕하세요 <span aria-hidden="true">🐜</span>
        </h1>
        <p className="greeting-sub">{monthLabel(month)}도 티끌을 모아 볼까요?</p>
      </header>

      <section className="card goal-card" aria-label="이번 달 절약 목표">
        <div className="donut-wrap">
          <Donut ratio={progress.ratio} label={`이번 달 목표 달성률 ${Math.round(progress.percent)}퍼센트`}>
            <strong className="donut-percent">{Math.round(progress.percent)}%</strong>
            <span className="donut-caption">달성</span>
          </Donut>
        </div>
        <div className="goal-info">
          <p className="card-label">이번 달 아낀 돈</p>
          <p className="goal-amount">
            <strong>{formatNumber(saved)}</strong>원
          </p>
          <p className="goal-target">목표 {formatWon(state.monthlyGoal)}</p>
          {progress.reached ? (
            <p className="goal-message done">🎉 목표를 채웠어요!</p>
          ) : (
            <p className="goal-message">
              {progress.goal > 0 ? `${formatWon(progress.remain)}만큼 남았어요` : "목표 금액을 정해 보세요"}
            </p>
          )}
          <button className="btn btn-soft btn-small" onClick={onEditGoal}>
            목표 금액 변경
          </button>
        </div>
      </section>

      {state.reminderEnabled && active && activeProgress && canCheckInToday(active, now) && (
        <button className="reminder-card" onClick={onOpenChallenges}>
          <span className="reminder-icon" aria-hidden="true">
            🔔
          </span>
          <span className="reminder-text">
            <b>오늘 {active.title} 체크 전이에요</b>
            <em>
              {activeProgress.dayNo}일차 · 오늘 성공 체크를 남겨 주세요
            </em>
          </span>
        </button>
      )}

      <section className="section">
        <div className="section-head">
          <h2>오늘 아낀 지출</h2>
          <span className="section-hint">한 번 누르면 바로 기록돼요</span>
        </div>

        {/* 영수증 사진만 올리면 금액·카테고리가 채워지는 입구 — 직접 입력 화면 맨 위로 이어져요 */}
        <button className="receipt-entry" onClick={() => setManualOpen(true)}>
          <span className="receipt-entry-icon" aria-hidden="true">
            📷
          </span>
          <span className="receipt-entry-text">
            <b>영수증 사진으로 자동 채우기</b>
            <em>사진을 올리면 아낀 금액·카테고리를 채워 드려요</em>
          </span>
          <span className="receipt-entry-arrow" aria-hidden="true">
            →
          </span>
        </button>

        <div className="quick-grid">
          {quickCategories().map((category) => (
            <button
              key={category.id}
              className="quick-button"
              onClick={() => quickAdd(category.id)}
              aria-label={`${category.label} 참기 ${formatWon(category.quickAmount)} 기록`}
            >
              <span className="quick-emoji" aria-hidden="true">
                {category.emoji}
              </span>
              <span className="quick-label">{category.label} 참기</span>
              <span className="quick-amount">+{formatNumber(category.quickAmount)}원</span>
            </button>
          ))}
          <button className="quick-button is-manual" onClick={() => setManualOpen(true)}>
            <span className="quick-emoji" aria-hidden="true">
              ✏️
            </span>
            <span className="quick-label">직접 입력</span>
            <span className="quick-amount">사진·금액·메모</span>
          </button>
        </div>
      </section>

      {active && activeProgress && (
        <section className="card active-card" aria-label="진행 중인 챌린지">
          <div className="active-head">
            <span className="active-emoji" aria-hidden="true">
              {active.emoji}
            </span>
            <div className="active-title">
              <b>{active.title}</b>
              <em>
                {activeProgress.dayNo}일차 / {activeProgress.days}일 · 성공 {activeProgress.checked}일
              </em>
            </div>
            <span className="pill">{activeProgress.percent}%</span>
          </div>
          <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={activeProgress.percent}>
            <span style={{ width: `${activeProgress.percent}%` }} />
          </div>
          <div className="active-actions">
            {activeProgress.isTodayChecked ? (
              <span className="checked-today">오늘 체크 완료 ✓</span>
            ) : canCheckInToday(active, now) ? (
              <button
                className="btn btn-primary btn-small"
                onClick={() => {
                  update((prev) => checkInActive(prev, now));
                  notify(`오늘 성공 체크! ${activeProgress.checked + 1}일째예요`);
                }}
              >
                오늘 성공 체크
              </button>
            ) : (
              <span className="checked-today">오늘은 체크할 수 없어요</span>
            )}
            <button className="link-button" onClick={onOpenChallenges}>
              챌린지 탭에서 보기 →
            </button>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>카테고리별 절약</h2>
          <span className="section-hint">이번 달</span>
        </div>
        <div className="card stat-list">
          {CATEGORIES.filter((c) => c.id !== "etc" || totals.etc > 0).map((category) => {
            const amount = totals[category.id] ?? 0;
            const ratio = saved > 0 ? amount / saved : 0;
            return (
              <div className="stat-row" key={category.id}>
                <span className="stat-name">
                  <span aria-hidden="true">{category.emoji}</span> {category.label}
                </span>
                <span className="stat-track" aria-hidden="true">
                  <span style={{ width: `${Math.round(ratio * 100)}%`, background: category.color }} />
                </span>
                <span className="stat-amount">{formatWon(amount)}</span>
              </div>
            );
          })}
          {saved === 0 && <p className="empty-text">아직 이번 달 기록이 없어요. 위 버튼으로 첫 티끌을 모아 보세요.</p>}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>최근 기록</h2>
          <span className="section-hint">탭해서 지울 수 있어요</span>
        </div>
        {recent.length === 0 ? (
          <div className="card empty-card">
            <p>기록이 쌓이면 여기에 보여요.</p>
            <p className="empty-sub">카페·배달·택시를 참은 만큼 하나씩 남겨 보세요.</p>
          </div>
        ) : (
          <ul className="record-list">
            {recent.map((record) => {
              const category = categoryById(record.categoryId);
              return (
                <li key={record.id} className="record-row">
                  <span className="record-emoji" aria-hidden="true">
                    {category.emoji}
                  </span>
                  <span className="record-main">
                    <b>{record.memo || `${category.label} 참기`}</b>
                    <em>
                      {record.date.slice(5).replace("-", ".")} · {category.label}
                    </em>
                  </span>
                  <span className="record-amount">+{formatNumber(record.amount)}원</span>
                  <button
                    className="record-delete"
                    onClick={() => deleteRecord(record)}
                    aria-label={`${record.memo || `${category.label} 참기`} 기록 삭제`}
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ManualSheet
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        deps={entryDeps}
        onSave={(categoryId, amount, memo, autofilled) => {
          const record = createRecord({ amount, categoryId, memo }, now);
          setManualOpen(false);
          if (!record) return;
          update((prev) => appendRecord(prev, record));
          notify(`+${formatWon(record.amount)} 기록했어요`, () => update((prev) => removeRecord(prev, record.id)));
          recordSaving(record.amount, "manual");
          if (autofilled) trackEvent("saving_recorded_with_autofill", { amount_bucket: amountBucket(record.amount) });
        }}
      />
    </div>
  );
}

interface ManualSheetProps {
  open: boolean;
  onClose: () => void;
  onSave: (categoryId: CategoryId, amount: number, memo: string, autofilled: boolean) => void;
  deps?: { engine?: OcrEngine; picker?: ImagePicker };
}

/** 직접 입력 화면 — 맨 위에서 영수증·결제 문자로 자동 채우고, 사용자는 확인·수정만 해요 */
export function ManualSheet({ open, onClose, onSave, deps }: ManualSheetProps) {
  const [categoryId, setCategoryId] = useState<CategoryId>("etc");
  const [amountText, setAmountText] = useState("");
  const [memo, setMemo] = useState("");
  const [fillNote, setFillNote] = useState<string | null>(null);
  const [autofilled, setAutofilled] = useState(false);
  const amount = parseAmount(amountText);

  useEffect(() => {
    if (open) {
      setCategoryId("etc");
      setAmountText("");
      setMemo("");
      setFillNote(null);
      setAutofilled(false);
    }
  }, [open]);

  const handleFill = (fill: AutofillFill) => {
    if (fill.values.categoryId) setCategoryId(fill.values.categoryId);
    if (fill.values.amount && fill.values.amount > 0) setAmountText(formatNumber(fill.values.amount));
    if (fill.values.memo) setMemo(fill.values.memo.slice(0, 40));
    const where = fill.source === "photo" ? "영수증 사진" : fill.source === "text" ? "결제 글자" : "자주 쓰는 항목";
    setFillNote(`${where}에서 채웠어요 — 다르면 고쳐 주세요`);
    setAutofilled(true);
  };

  return (
    <Sheet
      open={open}
      title="직접 입력"
      description="영수증 사진이나 결제 문자로 채우고, 확인만 해 주세요."
      onClose={onClose}
      footer={
        <button
          className="btn btn-primary btn-block"
          disabled={amount <= 0}
          onClick={() => onSave(categoryId, amount, memo, autofilled)}
        >
          {amount > 0 ? `${formatWon(amount)} 기록하기` : "금액을 입력해 주세요"}
        </button>
      }
    >
      <ReceiptAutofill onFill={handleFill} engine={deps?.engine} picker={deps?.picker} />

      <div className="field-group">
        <span className="field-label">카테고리</span>
        <div className="chip-row">
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              className={`chip ${categoryId === category.id ? "is-selected" : ""}`}
              onClick={() => setCategoryId(category.id)}
            >
              <span aria-hidden="true">{category.emoji}</span> {category.label}
            </button>
          ))}
        </div>
      </div>

      <label className="field-group">
        <span className="field-label">아낀 금액</span>
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-label="아낀 금액"
          />
          <span className="amount-unit">원</span>
        </span>
        <span className="field-hint">{amount > 0 ? formatWon(amount) : "예: 5,500"}</span>
      </label>

      <label className="field-group">
        <span className="field-label">메모 (선택)</span>
        <input
          className="text-input"
          value={memo}
          maxLength={40}
          placeholder="예: 커피 대신 집에서"
          onChange={(e) => setMemo(e.target.value)}
        />
      </label>

      {fillNote && <p className="fill-note">{fillNote}</p>}
    </Sheet>
  );
}
