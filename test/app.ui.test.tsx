// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
import { STORAGE_KEY } from "../src/state/store";

/**
 * 화면 흐름 점검: 실제 사용자가 누르는 순서대로 앱을 조작해 봐요.
 * (광고는 토스 앱 밖(jsdom)에서는 지원되지 않아 조용히 건너뛰는 경로를 확인해요)
 */

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("홈 > 1탭 기록", () => {
  it("카페 참기를 누르면 이번 달 절약액과 목표 도넛이 바로 바뀌어요", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { name: /안녕하세요/ })).toBeTruthy();
    expect(screen.getByText("0", { selector: ".goal-amount strong" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "카페 참기 5,500원 기록" }));

    expect(screen.getByText("5,500", { selector: ".goal-amount strong" })).toBeTruthy();
    expect(screen.getByText("☕ 카페 참기 +5,500원 기록했어요")).toBeTruthy();
    // 최근 기록에 한 건이 보여요
    expect(screen.getByText("카페 참기", { selector: ".record-main b" })).toBeTruthy();
  });

  it("기록을 지우면 '되돌리기'로 되살릴 수 있어요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "배달 참기 18,000원 기록" }));
    expect(screen.getByText("18,000", { selector: ".goal-amount strong" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /배달 참기 기록 삭제/ }));
    expect(screen.getByText("0", { selector: ".goal-amount strong" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(screen.getByText("18,000", { selector: ".goal-amount strong" })).toBeTruthy();
  });

  it("직접 입력으로 금액과 메모를 남길 수 있어요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /직접 입력/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("아낀 금액"), "4200");
    await user.type(within(dialog).getByPlaceholderText("예: 커피 대신 집에서"), "야식 참기");
    await user.click(within(dialog).getByRole("button", { name: /4,200원 기록하기/ }));

    expect(screen.getByText("4,200", { selector: ".goal-amount strong" })).toBeTruthy();
    expect(screen.getByText("야식 참기", { selector: ".record-main b" })).toBeTruthy();
  });

  it("목표 금액을 바꾸면 저장되고 도넛 계산에 쓰여요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "목표 금액 변경" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "100,000원" }));
    await user.click(within(dialog).getByRole("button", { name: /100,000원로 정하기/ }));

    expect(screen.getByText("목표 100,000원")).toBeTruthy();
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    expect(stored.monthlyGoal).toBe(100_000);
  });
});

describe("챌린지", () => {
  it("1일 챌린지를 시작하고 체크해서 완료 포인트를 받아요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "챌린지" }));
    expect(screen.getByRole("heading", { name: "챌린지" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /카페 참기/ }));
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "1일" }));
    expect(within(sheet).getByText("5,500원")).toBeTruthy();
    expect(within(sheet).getByText("100P")).toBeTruthy();
    await user.click(within(sheet).getByRole("button", { name: "챌린지 시작하기" }));

    // 진행 중 카드
    expect(screen.getByText("오늘 성공 체크")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "오늘 성공 체크" }));
    expect(screen.getByText("오늘 성공 체크 완료 ✓")).toBeTruthy();

    // 완료 버튼과 광고 사전 안내
    expect(screen.getByText("[광고 안내] 완료하면 짧은 광고가 표시될 수 있어요.")).toBeTruthy();
    const completeButton = screen.getByRole("button", { name: /완료하고 포인트 받기/ });
    expect(within(completeButton).getByText("광고 안내")).toBeTruthy();

    await user.click(completeButton);

    // 리워드에 100P 적립
    await user.click(screen.getByRole("button", { name: "리워드" }));
    expect(screen.getByText("100", { selector: ".reward-points strong" })).toBeTruthy();
    expect(screen.getByText("☕ 카페 참기 1일 완료")).toBeTruthy();
  });

  it("진행 중인 챌린지가 있으면 새 챌린지 시작을 막아요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "챌린지" }));
    await user.click(screen.getByRole("button", { name: /편의점 참기/ }));
    let sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "3일" }));
    await user.click(within(sheet).getByRole("button", { name: "챌린지 시작하기" }));

    await user.click(screen.getByRole("button", { name: /배달음식 줄이기/ }));
    sheet = screen.getByRole("dialog");
    const startButton = within(sheet).getByRole("button", { name: "진행 중인 챌린지가 있어요" });
    expect((startButton as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("설정", () => {
  it("리마인드를 켜면 홈에 오늘 체크 안내가 떠요", async () => {
    const user = userEvent.setup();
    render(<App />);

    // 챌린지 하나 시작
    await user.click(screen.getByRole("button", { name: "챌린지" }));
    await user.click(screen.getByRole("button", { name: /카페 참기/ }));
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: "3일" }));
    await user.click(within(sheet).getByRole("button", { name: "챌린지 시작하기" }));

    await user.click(screen.getByRole("button", { name: "설정" }));
    await user.click(screen.getByRole("switch", { name: "챌린지 리마인드" }));
    expect(screen.getByRole("switch", { name: "챌린지 리마인드" }).getAttribute("aria-checked")).toBe("true");

    await user.click(screen.getByRole("button", { name: "홈" }));
    expect(screen.getByText("오늘 카페 참기 체크 전이에요")).toBeTruthy();
  });

  it("기록 초기화는 확인을 받은 뒤에만 지워요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "카페 참기 5,500원 기록" }));
    await user.click(screen.getByRole("button", { name: "설정" }));
    await user.click(screen.getByRole("button", { name: "기록 초기화" }));

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/되돌릴 수 없어요/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "취소" }));

    await user.click(screen.getByRole("button", { name: "홈" }));
    expect(screen.getByText("5,500", { selector: ".goal-amount strong" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "설정" }));
    await user.click(screen.getByRole("button", { name: "기록 초기화" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "모두 지우기" }));

    await user.click(screen.getByRole("button", { name: "홈" }));
    await waitFor(() => expect(screen.getByText("0", { selector: ".goal-amount strong" })).toBeTruthy());
  });
});
