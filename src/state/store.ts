import { useCallback, useEffect, useState } from "react";
import { createInitialState } from "../domain/types";
import type { AppState } from "../domain/types";

/** 저장 키: 구조가 바뀌면 버전을 올려요 */
export const STORAGE_KEY = "saving-ant:state:v2";

/** localStorage에서 읽은 값이 이 앱의 상태인지 최소한만 확인해요 */
export function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<AppState>;
  return (
    typeof v.monthlyGoal === "number" &&
    Array.isArray(v.records) &&
    Array.isArray(v.completedChallenges) &&
    Array.isArray(v.pointEntries) &&
    typeof v.reminderEnabled === "boolean"
  );
}

export function loadState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    if (!isAppState(parsed)) return createInitialState();
    // 예전 버전 파일에 빠진 항목이 있으면 기본값으로 채워요.
    return { ...createInitialState(), ...parsed, version: 2 };
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * 앱 상태 훅 — 모든 변경은 도메인 함수를 거쳐요.
 * 변경할 때마다 localStorage에 바로 저장하므로 앱을 닫아도 기록이 남아요.
 */
export function useAppStore() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const ok = saveState(state);
    setSaveFailed(!ok);
  }, [state]);

  const update = useCallback((fn: (prev: AppState) => AppState) => {
    setState((prev) => fn(prev));
  }, []);

  const reset = useCallback(() => {
    setState(createInitialState());
  }, []);

  return { state, update, reset, saveFailed };
}
