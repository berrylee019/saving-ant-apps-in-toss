import { useState } from "react";
import { ConfirmDialog } from "../components/Sheet";
import { HomeScreenShareCard } from "../components/HomeScreenShareCard";
import { USING_LIVE_AD_GROUP_IDS } from "../ads/adConfig";
import type { AppState } from "../domain/types";
import { formatWon } from "../lib/format";

interface SettingsProps {
  state: AppState;
  update: (fn: (prev: AppState) => AppState) => void;
  reset: () => void;
  notify: (message: string) => void;
  onEditGoal: () => void;
  saveFailed: boolean;
}

export function Settings({ state, update, reset, notify, onEditGoal, saveFailed }: SettingsProps) {
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <div className="page">
      <header className="page-head">
        <h1>설정</h1>
        <p>기록은 이 기기에만 저장돼요.</p>
      </header>

      <section className="section">
        <div className="section-head">
          <h2>이번 달 목표</h2>
        </div>
        <div className="card setting-card">
          <div className="setting-row">
            <div className="setting-text">
              <b>절약 목표 금액</b>
              <em>홈 화면 도넛에 표시돼요</em>
            </div>
            <span className="setting-value">{formatWon(state.monthlyGoal)}</span>
          </div>
          <button className="btn btn-soft btn-block btn-small" onClick={onEditGoal}>
            목표 금액 변경
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>챌린지 리마인드</h2>
        </div>
        <div className="card setting-card">
          <div className="setting-row">
            <div className="setting-text">
              <b>오늘 체크 안내</b>
              <em>앱을 열었을 때 남은 체크를 알려 드려요</em>
            </div>
            <button
              className={`switch ${state.reminderEnabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={state.reminderEnabled}
              aria-label="챌린지 리마인드"
              onClick={() => update((prev) => ({ ...prev, reminderEnabled: !prev.reminderEnabled }))}
            >
              <span className="switch-knob" />
            </button>
          </div>
          <p className="setting-footnote">휴대폰으로 푸시 알림을 보내지는 않아요. 앱 안에서만 안내해요.</p>

          <div className="preview-label">미리보기</div>
          <div className={`reminder-card is-preview ${state.reminderEnabled ? "" : "is-dim"}`} aria-hidden="true">
            <span className="reminder-icon">🔔</span>
            <span className="reminder-text">
              <b>오늘 카페 참기 체크 전이에요</b>
              <em>3일차 · 오늘 성공 체크를 남겨 주세요</em>
            </span>
          </div>
          <p className="setting-footnote">
            {state.reminderEnabled
              ? "지금은 켜져 있어요. 진행 중인 챌린지가 있고 오늘 체크를 안 했으면 홈 화면에 안내가 떠요."
              : "켜면 홈 화면에 안내가 떠요."}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>기록 관리</h2>
        </div>
        <div className="card setting-card">
          <div className="setting-row">
            <div className="setting-text">
              <b>기록 초기화</b>
              <em>절약 기록·챌린지·개미 포인트가 모두 지워져요</em>
            </div>
          </div>
          <button className="btn btn-danger-soft btn-block btn-small" onClick={() => setResetOpen(true)}>
            기록 초기화
          </button>
          {saveFailed && <p className="sheet-warn">저장 공간을 쓸 수 없어 기록이 유지되지 않을 수 있어요.</p>}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>앱 정보</h2>
        </div>
        <div className="card info-card">
          <div className="info-row">
            <span>앱 이름</span>
            <b>티끌모아</b>
          </div>
          <div className="info-row">
            <span>버전</span>
            <b>1.0.0</b>
          </div>
          <div className="info-row">
            <span>결제</span>
            <b>무료 · 인앱결제 없음</b>
          </div>
          <div className="info-row">
            <span>광고</span>
            <b>{USING_LIVE_AD_GROUP_IDS ? "배너·전면 광고" : "광고 ID 확인 필요"}</b>
          </div>
          <p className="info-note">
            티끌모아는 무료 도구 앱이며, 광고 수익으로 운영돼요. 적은 금액이라도 아낀 지출을 직접 기록해 습관을 만들어 보세요.
          </p>
          <p className="info-note">
            기록은 이 기기(브라우저 저장소)에만 저장되고 서버로 보내지 않아요. 앱을 지우면 기록도 함께 사라지며, 초기화한 기록은
            되돌릴 수 없어요.
          </p>
        </div>
      </section>

      {/* 홈 화면 추가·공유 안내: 설정 화면 맨 아래에 두는 카드예요. (자동 팝업 아님) */}
      <HomeScreenShareCard />

      <ConfirmDialog
        open={resetOpen}
        title="모든 기록을 지울까요?"
        message="절약 기록, 진행 중인 챌린지, 개미 포인트가 모두 지워져요. 지운 기록은 되돌릴 수 없어요."
        confirmLabel="모두 지우기"
        tone="danger"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          reset();
          setResetOpen(false);
          notify("모든 기록을 지웠어요");
        }}
      />
    </div>
  );
}
