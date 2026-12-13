import { useEffect, useState } from "react";
import { ConfirmDialog, Sheet } from "../components/Sheet";
import { abandonChallenge, canCheckInToday, challengeProgress, checkInActive, expectedSavings, isValidDays, rewardPoints, startChallenge, type ChallengeSpec } from "../domain/challenges";
import { categoryTotals, monthlySaved } from "../domain/savings";
import {
  CATEGORIES,
  CHALLENGE_TEMPLATES,
  DIFFICULTY_LABEL,
  MAX_CHALLENGE_DAYS,
  MIN_CHALLENGE_DAYS,
  categoryById,
  type AppState,
  type CategoryId,
  type ChallengeTemplate,
} from "../domain/types";
import { monthKeyOf } from "../lib/date";
import { formatNumber, formatWon, parseAmount } from "../lib/format";

const DAY_PRESETS = [1, 3, 5, 7];

interface ChallengesProps {
  state: AppState;
  now: Date;
  update: (fn: (prev: AppState) => AppState) => void;
  notify: (message: string, undo?: () => void) => void;
  onComplete: () => void;
}

export function Challenges({ state, now, update, notify, onComplete }: ChallengesProps) {
  const month = monthKeyOf(now);
  const totals = categoryTotals(state.records, month);
  const monthSaved = monthlySaved(state.records, month);
  const [selectedTemplate, setSelectedTemplate] = useState<ChallengeTemplate | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [abandonOpen, setAbandonOpen] = useState(false);

  const active = state.activeChallenge;
  const progress = active ? challengeProgress(active, now) : null;

  const begin = (spec: ChallengeSpec) => {
    const result = startChallenge(state, spec, now);
    if (!result.ok) {
      const message =
        result.reason === "active-exists"
          ? "이미 진행 중인 챌린지가 있어요. 하나를 마친 뒤에 시작할 수 있어요."
          : result.reason === "invalid-days"
            ? `도전 기간은 ${MIN_CHALLENGE_DAYS}~${MAX_CHALLENGE_DAYS}일 사이로 정해 주세요.`
            : result.reason === "empty-title"
              ? "챌린지 이름을 적어 주세요."
              : "금액을 확인해 주세요.";
      notify(message);
      return;
    }
    update(() => result.state);
    setSelectedTemplate(null);
    setCustomOpen(false);
    notify(`${result.challenge.emoji} ${result.challenge.title} ${result.challenge.days}일 도전을 시작했어요!`);
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>챌린지</h1>
        <p>짧게 정하고 매일 체크하면 개미 포인트가 쌓여요.</p>
      </header>

      <section className="section">
        <div className="section-head">
          <h2>이번 달 절약</h2>
          <span className="section-hint">합계 {formatWon(monthSaved)}</span>
        </div>
        <div className="summary-grid">
          {CATEGORIES.filter((c) => c.id !== "etc").map((category) => (
            <div className="summary-card" key={category.id}>
              <span className="summary-emoji" aria-hidden="true">
                {category.emoji}
              </span>
              <span className="summary-label">{category.label}</span>
              <strong className="summary-amount">{formatNumber(totals[category.id] ?? 0)}원</strong>
            </div>
          ))}
        </div>
      </section>

      {active && progress && (
        <section className="card active-card" aria-label="진행 중인 챌린지">
          <div className="active-head">
            <span className="active-emoji" aria-hidden="true">
              {active.emoji}
            </span>
            <div className="active-title">
              <b>{active.title}</b>
              <em>
                {DIFFICULTY_LABEL[active.difficulty]} · {active.days}일 · {progress.dayNo}일차
              </em>
            </div>
            <span className="pill">{progress.percent}%</span>
          </div>
          <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
            <span style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="active-meta">
            성공 {progress.checked}일 / {progress.days}일 · 예상 절약 {formatWon(expectedSavings(active.dailyAmount, active.days))} · 보상 최대{" "}
            {formatNumber(rewardPoints(active.difficulty, active.days))}P
          </p>

          {progress.isTodayChecked ? (
            <p className="checked-today">오늘 성공 체크 완료 ✓</p>
          ) : canCheckInToday(active, now) ? (
            <button
              className="btn btn-soft btn-block"
              onClick={() => {
                update((prev) => checkInActive(prev, now));
                notify(`오늘 성공 체크! ${progress.checked + 1}일째예요`);
              }}
            >
              오늘 성공 체크
            </button>
          ) : (
            <p className="checked-today">오늘은 체크할 수 없어요</p>
          )}

          {progress.canComplete ? (
            <div className="complete-block">
              <p className="complete-earned">
                {progress.earnedPoints > 0
                  ? `성공 ${progress.checked}일 · ${formatNumber(progress.earnedPoints)}P를 받아요`
                  : "성공한 날이 없어 받을 포인트는 없어요"}
              </p>
              <p className="ad-notice">[광고 안내] 완료하면 짧은 광고가 표시될 수 있어요.</p>
              <button className="btn btn-primary btn-block btn-with-ad" onClick={onComplete}>
                완료하고 포인트 받기
                <span className="ad-badge">광고 안내</span>
              </button>
            </div>
          ) : (
            <p className="active-hint">
              매일 체크하면 마지막 날에 완료할 수 있어요 ({progress.remainingChecks}일 남음)
            </p>
          )}

          <button className="link-button quit" onClick={() => setAbandonOpen(true)}>
            챌린지 그만두기
          </button>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>도전해 볼 챌린지</h2>
          <span className="section-hint">카드를 누르면 기간을 정할 수 있어요</span>
        </div>
        <ul className="challenge-list">
          {CHALLENGE_TEMPLATES.map((template) => (
            <li key={template.id}>
              <button className="card challenge-card" onClick={() => setSelectedTemplate(template)}>
                <span className="challenge-emoji" aria-hidden="true">
                  {template.emoji}
                </span>
                <span className="challenge-main">
                  <b>{template.title}</b>
                  <em>
                    {template.summary} · 하루 {formatWon(template.dailyAmount)} 기준
                  </em>
                </span>
                <span className={`difficulty difficulty-${template.difficulty}`}>{DIFFICULTY_LABEL[template.difficulty]}</span>
              </button>
            </li>
          ))}
          <li>
            <button className="card challenge-card is-custom" onClick={() => setCustomOpen(true)}>
              <span className="challenge-emoji" aria-hidden="true">
                ➕
              </span>
              <span className="challenge-main">
                <b>나만의 챌린지 만들기</b>
                <em>이름·카테고리·하루 절약액을 직접 정해요</em>
              </span>
            </button>
          </li>
        </ul>
      </section>

      <p className="page-note">
        챌린지는 앱 안에서 기록하는 습관 도구예요. 개미 포인트는 현금·쿠폰으로 바꿀 수 없어요.
      </p>

      <StartSheet
        open={selectedTemplate !== null}
        template={selectedTemplate}
        hasActive={Boolean(active)}
        onClose={() => setSelectedTemplate(null)}
        onStart={begin}
      />

      <CustomSheet open={customOpen} hasActive={Boolean(active)} onClose={() => setCustomOpen(false)} onStart={begin} />

      <ConfirmDialog
        open={abandonOpen}
        title="챌린지를 그만둘까요?"
        message="지금까지의 성공 체크는 사라지고 개미 포인트도 받을 수 없어요."
        confirmLabel="그만두기"
        tone="danger"
        onCancel={() => setAbandonOpen(false)}
        onConfirm={() => {
          update((prev) => abandonChallenge(prev));
          setAbandonOpen(false);
          notify("챌린지를 그만뒀어요");
        }}
      />
    </div>
  );
}

interface StartSheetProps {
  open: boolean;
  template: ChallengeTemplate | null;
  hasActive: boolean;
  onClose: () => void;
  onStart: (spec: ChallengeSpec) => void;
}

function StartSheet({ open, template, hasActive, onClose, onStart }: StartSheetProps) {
  const [days, setDays] = useState(3);
  const [customDays, setCustomDays] = useState("");
  const [useCustom, setUseCustom] = useState(false);

  useEffect(() => {
    if (open) {
      setDays(3);
      setCustomDays("");
      setUseCustom(false);
    }
  }, [open]);

  if (!template) return null;

  const effectiveDays = useCustom ? parseAmount(customDays, 99) : days;
  const valid = isValidDays(effectiveDays);

  return (
    <Sheet
      open={open}
      title={`${template.emoji} ${template.title}`}
      description={`${template.summary} · 난이도 ${DIFFICULTY_LABEL[template.difficulty]}`}
      onClose={onClose}
      footer={
        <button
          className="btn btn-primary btn-block"
          disabled={hasActive || !valid}
          onClick={() =>
            onStart({
              templateId: template.id,
              title: template.title,
              emoji: template.emoji,
              categoryId: template.categoryId,
              difficulty: template.difficulty,
              dailyAmount: template.dailyAmount,
              days: effectiveDays,
            })
          }
        >
          {hasActive ? "진행 중인 챌린지가 있어요" : "챌린지 시작하기"}
        </button>
      }
    >
      <div className="field-group">
        <span className="field-label">도전 기간</span>
        <div className="chip-row">
          {DAY_PRESETS.map((preset) => (
            <button
              key={preset}
              className={`chip ${!useCustom && days === preset ? "is-selected" : ""}`}
              onClick={() => {
                setUseCustom(false);
                setDays(preset);
              }}
            >
              {preset}일
            </button>
          ))}
          <button
            className={`chip ${useCustom ? "is-selected" : ""}`}
            onClick={() => {
              setUseCustom(true);
              setCustomDays(String(days));
            }}
          >
            직접 입력
          </button>
        </div>
        {useCustom && (
          <span className="amount-input">
            <input
              inputMode="numeric"
              autoComplete="off"
              value={customDays}
              aria-label="도전 기간 직접 입력"
              placeholder={`${MIN_CHALLENGE_DAYS}~${MAX_CHALLENGE_DAYS}`}
              onChange={(e) => setCustomDays(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
            />
            <span className="amount-unit">일</span>
          </span>
        )}
        <span className="field-hint">
          {valid ? `${MIN_CHALLENGE_DAYS}~${MAX_CHALLENGE_DAYS}일 사이로 정할 수 있어요` : `도전 기간은 ${MIN_CHALLENGE_DAYS}~${MAX_CHALLENGE_DAYS}일이에요`}
        </span>
      </div>

      <div className="estimate-card">
        <div>
          <span>예상 절약 목표</span>
          <strong>{formatWon(expectedSavings(template.dailyAmount, effectiveDays))}</strong>
        </div>
        <div>
          <span>보상 개미 포인트 (모두 성공 시)</span>
          <strong>{formatNumber(rewardPoints(template.difficulty, effectiveDays))}P</strong>
        </div>
      </div>
      <p className="sheet-note">
        시작하면 매일 <b>오늘 성공 체크</b>로 기록해요. 마지막 날이 지나면 성공한 날만큼 포인트를 받고 챌린지를 마칠 수 있어요.
        포인트는 앱 안 성취 기록이며 현금·쿠폰으로 바꿀 수 없어요.
      </p>
      {hasActive && <p className="sheet-warn">이미 진행 중인 챌린지가 있어요. 하나를 마친 뒤에 시작할 수 있어요.</p>}
    </Sheet>
  );
}

interface CustomSheetProps {
  open: boolean;
  hasActive: boolean;
  onClose: () => void;
  onStart: (spec: ChallengeSpec) => void;
}

function CustomSheet({ open, hasActive, onClose, onStart }: CustomSheetProps) {
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<CategoryId>("cafe");
  const [dailyText, setDailyText] = useState("");
  const [days, setDays] = useState(3);
  const [customDays, setCustomDays] = useState("");
  const [useCustom, setUseCustom] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle("");
      setCategoryId("cafe");
      setDailyText("");
      setDays(3);
      setCustomDays("");
      setUseCustom(false);
    }
  }, [open]);

  const dailyAmount = parseAmount(dailyText);
  const effectiveDays = useCustom ? parseAmount(customDays, 99) : days;
  const valid = title.trim().length > 0 && isValidDays(effectiveDays) && dailyAmount > 0;

  return (
    <Sheet
      open={open}
      title="나만의 챌린지"
      description="참고 싶은 소비를 직접 정해 보세요."
      onClose={onClose}
      footer={
        <button
          className="btn btn-primary btn-block"
          disabled={hasActive || !valid}
          onClick={() =>
            onStart({
              templateId: "custom",
              title,
              emoji: categoryById(categoryId).emoji,
              categoryId,
              difficulty: "easy",
              dailyAmount,
              days: effectiveDays,
            })
          }
        >
          {hasActive ? "진행 중인 챌린지가 있어요" : "챌린지 시작하기"}
        </button>
      }
    >
      <label className="field-group">
        <span className="field-label">챌린지 이름</span>
        <input
          className="text-input"
          value={title}
          maxLength={24}
          placeholder="예: 주말 외식 줄이기"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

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
        <span className="field-label">하루 예상 절약액</span>
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={dailyText}
            placeholder="0"
            aria-label="하루 예상 절약액"
            onChange={(e) => setDailyText(e.target.value)}
          />
          <span className="amount-unit">원</span>
        </span>
      </label>

      <div className="field-group">
        <span className="field-label">도전 기간</span>
        <div className="chip-row">
          {DAY_PRESETS.map((preset) => (
            <button
              key={preset}
              className={`chip ${!useCustom && days === preset ? "is-selected" : ""}`}
              onClick={() => {
                setUseCustom(false);
                setDays(preset);
              }}
            >
              {preset}일
            </button>
          ))}
          <button
            className={`chip ${useCustom ? "is-selected" : ""}`}
            onClick={() => {
              setUseCustom(true);
              setCustomDays(String(days));
            }}
          >
            직접 입력
          </button>
        </div>
        {useCustom && (
          <span className="amount-input">
            <input
              inputMode="numeric"
              autoComplete="off"
              value={customDays}
              aria-label="도전 기간 직접 입력"
              placeholder={`${MIN_CHALLENGE_DAYS}~${MAX_CHALLENGE_DAYS}`}
              onChange={(e) => setCustomDays(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
            />
            <span className="amount-unit">일</span>
          </span>
        )}
      </div>

      <div className="estimate-card">
        <div>
          <span>예상 절약 목표</span>
          <strong>{formatWon(expectedSavings(dailyAmount, effectiveDays))}</strong>
        </div>
        <div>
          <span>보상 개미 포인트 (모두 성공 시)</span>
          <strong>{formatNumber(rewardPoints("easy", effectiveDays))}P</strong>
        </div>
      </div>
      {hasActive && <p className="sheet-warn">이미 진행 중인 챌린지가 있어요. 하나를 마친 뒤에 시작할 수 있어요.</p>}
    </Sheet>
  );
}
