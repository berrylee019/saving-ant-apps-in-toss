import { useCallback, useEffect, useState } from "react";
import { SafeArea } from "@apps-in-toss/web-framework";
import { AdBanner } from "./components/AdBanner";
import { Sheet } from "./components/Sheet";
import { TabBar, type TabId } from "./components/TabBar";
import { Toast } from "./components/Toast";
import { AD_GROUP_IDS, BANNER_SLOT_HEIGHT } from "./ads/adConfig";
import { useFullScreenAd } from "./ads/useFullScreenAd";
import { completeChallenge } from "./domain/challenges";
import { DEFAULT_MONTHLY_GOAL } from "./domain/types";
import { useAppStore } from "./state/store";
import { formatNumber, formatWon, parseAmount } from "./lib/format";
import { Home } from "./pages/Home";
import { Challenges } from "./pages/Challenges";
import { Rewards } from "./pages/Rewards";
import { Settings } from "./pages/Settings";

/** Safe Area 값을 못 읽는 환경(일반 브라우저)에서 쓸 기본 하단 여백 */
const BASE_BOTTOM_INSET = 16;
/** 탭 바 높이 */
const TABBAR_HEIGHT = 62;

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}

export function App() {
  const { state, update, reset, saveFailed } = useAppStore();
  const now = useNow();
  const [tab, setTab] = useState<TabId>("home");
  const [bottomInset, setBottomInset] = useState(BASE_BOTTOM_INSET);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);

  // 전면형 광고: '완료하고 포인트 받기' 버튼에서만, 3분 쿨다운으로 조용히 노출해요.
  const { show: showInterstitial } = useFullScreenAd({ adGroupId: AD_GROUP_IDS.interstitial });

  const notify = useCallback((message: string, undo?: () => void) => {
    setToast({ id: Date.now(), message, undo });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undo ? 6000 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  // 앱인토스 SDK 3.x SafeArea 하단 여백 적용 (일반 브라우저 fallback 포함)
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      const current = SafeArea.get();
      if (current && typeof current.bottom === "number" && Number.isFinite(current.bottom)) {
        setBottomInset(Math.max(BASE_BOTTOM_INSET, current.bottom));
      }
      if (typeof SafeArea.subscribe === "function") {
        unsubscribe = SafeArea.subscribe({
          onEvent: (insets) => {
            if (insets && typeof insets.bottom === "number" && Number.isFinite(insets.bottom)) {
              setBottomInset(Math.max(BASE_BOTTOM_INSET, insets.bottom));
            }
          },
        });
      }
    } catch {
      setBottomInset(BASE_BOTTOM_INSET);
    }
    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  const completeActive = useCallback(() => {
    const result = completeChallenge(state, now);
    if (!result.ok) {
      notify("모든 날을 성공 체크해야 완료할 수 있어요");
      return;
    }
    update(() => result.state);
    notify(
      result.completed.points > 0
        ? `${result.completed.emoji} ${result.completed.title} 완료! +${formatNumber(result.completed.points)}P`
        : `${result.completed.emoji} ${result.completed.title} 챌린지를 마쳤어요 (성공 ${result.completed.checkedDays ?? 0}일)`,
    );
    // 기록·포인트를 먼저 반영하고, 화면이 갱신된 뒤에 광고를 시도해요. (실패해도 앱은 그대로)
    window.setTimeout(() => showInterstitial(), 500);
  }, [state, now, update, notify, showInterstitial]);

  const contentPadding = bottomInset + TABBAR_HEIGHT + (bannerVisible ? BANNER_SLOT_HEIGHT : 0) + 28;

  return (
    <>
      <div className="app-shell" style={{ paddingBottom: contentPadding }}>
        {tab === "home" && (
          <Home
            state={state}
            now={now}
            update={update}
            notify={notify}
            onEditGoal={() => setGoalOpen(true)}
            onOpenChallenges={() => setTab("challenges")}
          />
        )}
        {tab === "challenges" && (
          <Challenges state={state} now={now} update={update} notify={notify} onComplete={completeActive} />
        )}
        {tab === "rewards" && <Rewards state={state} now={now} />}
        {tab === "settings" && (
          <Settings
            state={state}
            update={update}
            reset={reset}
            notify={notify}
            onEditGoal={() => setGoalOpen(true)}
            saveFailed={saveFailed}
          />
        )}
      </div>

      <div className="bottom-stack" style={{ paddingBottom: bottomInset }}>
        <AdBanner onVisibilityChange={setBannerVisible} />
        <TabBar active={tab} onChange={setTab} />
      </div>

      {toast && (
        <div className="toast-layer" style={{ bottom: contentPadding - 8 }}>
          <Toast
            message={toast.message}
            actionLabel={toast.undo ? "되돌리기" : undefined}
            onAction={toast.undo}
            onClose={() => setToast(null)}
          />
        </div>
      )}

      <GoalSheet
        open={goalOpen}
        current={state.monthlyGoal}
        onClose={() => setGoalOpen(false)}
        onSave={(goal) => {
          update((prev) => ({ ...prev, monthlyGoal: goal }));
          setGoalOpen(false);
          notify(`이번 달 목표를 ${formatWon(goal)}로 정했어요`);
        }}
      />
    </>
  );
}

interface GoalSheetProps {
  open: boolean;
  current: number;
  onClose: () => void;
  onSave: (goal: number) => void;
}

function GoalSheet({ open, current, onClose, onSave }: GoalSheetProps) {
  const [text, setText] = useState("");
  const goal = parseAmount(text, 99_999_999);
  const presets = [DEFAULT_MONTHLY_GOAL, 100_000, 200_000, 300_000];

  useEffect(() => {
    if (open) setText(String(current));
  }, [open, current]);

  return (
    <Sheet
      open={open}
      title="이번 달 절약 목표"
      description="목표를 정하면 홈 화면 도넛에 달성률이 표시돼요."
      onClose={onClose}
      footer={
        <button className="btn btn-primary btn-block" disabled={goal <= 0} onClick={() => onSave(goal)}>
          {goal > 0 ? `${formatWon(goal)}로 정하기` : "금액을 입력해 주세요"}
        </button>
      }
    >
      <label className="field-group">
        <span className="field-label">목표 금액</span>
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={text}
            aria-label="이번 달 절약 목표 금액"
            onChange={(e) => setText(e.target.value)}
          />
          <span className="amount-unit">원</span>
        </span>
        <span className="field-hint">{goal > 0 ? formatWon(goal) : "예: 150,000"}</span>
      </label>
      <div className="field-group">
        <span className="field-label">빠른 선택</span>
        <div className="chip-row">
          {[...new Set(presets)].map((preset) => (
            <button key={preset} className={`chip ${goal === preset ? "is-selected" : ""}`} onClick={() => setText(String(preset))}>
              {formatNumber(preset)}원
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
