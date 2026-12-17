// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
import { ManualSheet } from "../src/pages/Home";
import { OcrError, type OcrEngine } from "../src/lib/receipt/ocr";
import { PickerError, type ImagePicker } from "../src/lib/receipt/picker";

/**
 * 영수증 자동 채움 화면 흐름
 *
 * 검수 요청의 핵심인 **"사진을 올리면 금액·카테고리가 채워지고, 사용자는 확인·수정만 한다"** 를
 * 실제 화면 조작 순서대로 확인해요. OCR 엔진과 사진 선택기만 가짜로 바꿔 끼워요.
 * (실제 OCR 엔진 품질은 test/receiptParse.test.ts 의 실제 OCR 글자와 scripts/ocr-smoke.mjs 로 확인)
 */

const OCR_TEXT = [
  "스타벅스 강남2호점",
  "사업자123-45-67890",
  "아메리카노ㅜ 4,500",
  "카페라떼ㅜ 5,000",
  "샌드위치 _ 6500",
  "합계금액 _ 16,000",
  "부가세      1,454",
  "2026-12-17 14:21",
  "신용카드 승인 16,000원",
].join("\n");

function fakeEngine(text = OCR_TEXT): OcrEngine {
  return { recognize: vi.fn(async () => text) };
}

function fakePicker(result: string | null = "data:image/png;base64,AAAA"): ImagePicker {
  return { pick: vi.fn(async () => result) };
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("영수증 사진 → 자동 채움", () => {
  it("사진을 고르면 금액·카테고리·메모가 채워지고, 고친 값으로 저장할 수 있어요", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const engine = fakeEngine();
    const picker = fakePicker();

    render(<ManualSheet open onClose={() => {}} onSave={onSave} deps={{ engine, picker }} />);
    const sheet = screen.getByRole("dialog");

    // 직접 입력 화면 맨 위에 영수증 안내·버튼이 보여요
    expect(within(sheet).getByText("영수증으로 자동 채우기")).toBeTruthy();
    expect(within(sheet).getByText("사진은 기기 안에서만 읽고 저장하지 않아요.")).toBeTruthy();

    await user.click(within(sheet).getByRole("button", { name: /사진 찍기/ }));

    expect(picker.pick).toHaveBeenCalledWith("camera");
    expect(engine.recognize).toHaveBeenCalledTimes(1);

    // 금액·카테고리·메모가 자동으로 채워져요
    await waitFor(() => {
      expect((within(sheet).getByLabelText("아낀 금액") as HTMLInputElement).value).toBe("16,000");
    });
    const cafeChip = within(sheet).getByRole("button", { name: /카페/ });
    expect(cafeChip.className).toContain("is-selected");
    expect((within(sheet).getByPlaceholderText("예: 커피 대신 집에서") as HTMLInputElement).value).toContain("스타벅스");
    expect(within(sheet).getByText(/영수증 사진에서 채웠어요/)).toBeTruthy();
    expect(within(sheet).getByText(/16,000원을 찾았어요 · 카테고리 카페/)).toBeTruthy();

    // 사용자는 틀린 부분만 고쳐요 (16,000 → 15,000)
    const amountInput = within(sheet).getByLabelText("아낀 금액");
    await user.clear(amountInput);
    await user.type(amountInput, "15000");

    await user.click(within(sheet).getByRole("button", { name: /15,000원 기록하기/ }));
    expect(onSave).toHaveBeenCalledWith("cafe", 15_000, expect.stringContaining("스타벅스"), true);
  });

  it("사진 인식을 못 하면 안내만 하고 직접 입력은 그대로 할 수 있어요", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const engine: OcrEngine = {
      recognize: async () => {
        throw new OcrError("error", "엔진 없음");
      },
    };

    render(<ManualSheet open onClose={() => {}} onSave={onSave} deps={{ engine, picker: fakePicker() }} />);
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: /사진 찍기/ }));

    await waitFor(() => {
      expect(within(sheet).getByText(/사진 글자 인식을 쓰기 어려워요/)).toBeTruthy();
    });
    expect((within(sheet).getByLabelText("아낀 금액") as HTMLInputElement).value).toBe("");

    // 그대로 직접 입력해서 저장할 수 있어요
    await user.type(within(sheet).getByLabelText("아낀 금액"), "4200");
    await user.type(within(sheet).getByPlaceholderText("예: 커피 대신 집에서"), "야식 참기");
    await user.click(within(sheet).getByRole("button", { name: /4,200원 기록하기/ }));
    expect(onSave).toHaveBeenCalledWith("etc", 4_200, "야식 참기", false);
  });

  it("금액을 못 찾은 사진이면 고칠 수 있게 안내하고, 값을 채우지 않아요", async () => {
    const user = userEvent.setup();
    const engine = fakeEngine("감사합니다\n다음에 또 오세요");

    render(<ManualSheet open onClose={() => {}} onSave={vi.fn()} deps={{ engine, picker: fakePicker() }} />);
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: /앨범에서 고르기/ }));

    await waitFor(() => {
      expect(within(sheet).getByText(/사진에서 금액을 찾지 못했어요/)).toBeTruthy();
    });
    expect((within(sheet).getByLabelText("아낀 금액") as HTMLInputElement).value).toBe("");
  });

  it("사진 고르기를 취소하면 아무 일도 일어나지 않아요", async () => {
    const user = userEvent.setup();
    const engine = fakeEngine();
    render(<ManualSheet open onClose={() => {}} onSave={vi.fn()} deps={{ engine, picker: fakePicker(null) }} />);
    const sheet = screen.getByRole("dialog");

    await user.click(within(sheet).getByRole("button", { name: /앨범에서 고르기/ }));
    await waitFor(() => expect((engine.recognize as unknown as { mock: { calls: unknown[] } }).mock.calls.length).toBe(0));
    expect((within(sheet).getByLabelText("아낀 금액") as HTMLInputElement).value).toBe("");
  });

  it("사진 권한이 없으면 권한 안내를 보여 줘요", async () => {
    const user = userEvent.setup();
    const picker: ImagePicker = {
      pick: async () => {
        throw new PickerError("denied", "권한 없음");
      },
    };
    render(<ManualSheet open onClose={() => {}} onSave={vi.fn()} deps={{ engine: fakeEngine(), picker }} />);
    const sheet = screen.getByRole("dialog");

    await user.click(within(sheet).getByRole("button", { name: /사진 찍기/ }));
    await waitFor(() => expect(within(sheet).getByText(/사진 접근 권한이 없어요/)).toBeTruthy());
  });
});

describe("결제 문자 붙여넣기 · 자주 쓰는 항목", () => {
  it("결제 문자를 붙여넣으면 금액·카테고리를 채워요", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ManualSheet open onClose={() => {}} onSave={onSave} deps={{ engine: fakeEngine(), picker: fakePicker(null) }} />);
    const sheet = screen.getByRole("dialog");

    await user.click(within(sheet).getByText("결제 문자·영수증 글자 붙여넣기"));
    const pasteBox = within(sheet).getByLabelText("결제 문자 붙여넣기");
    await user.click(pasteBox);
    await user.paste("[Web발신] NH농협카드 승인 12,000원 스타벅스 12/17 14:21 누적 1,234,567원");
    await user.click(within(sheet).getByRole("button", { name: "글자에서 채우기" }));

    expect((within(sheet).getByLabelText("아낀 금액") as HTMLInputElement).value).toBe("12,000");
    expect(within(sheet).getByRole("button", { name: /카페/ }).className).toContain("is-selected");
    expect(within(sheet).getByText(/결제 글자에서 채웠어요/)).toBeTruthy();
  });

  it("자주 쓰는 항목을 한 번 누르면 카테고리·금액·메모가 한꺼번에 채워져요", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<ManualSheet open onClose={() => {}} onSave={onSave} deps={{ engine: fakeEngine(), picker: fakePicker(null) }} />);
    const sheet = screen.getByRole("dialog");

    await user.click(within(sheet).getByRole("button", { name: /커피 5,500원/ }));

    expect((within(sheet).getByLabelText("아낀 금액") as HTMLInputElement).value).toBe("5,500");
    expect(within(sheet).getByRole("button", { name: /카페/ }).className).toContain("is-selected");
    expect((within(sheet).getByPlaceholderText("예: 커피 대신 집에서") as HTMLInputElement).value).toBe("커피 대신 집에서");

    await user.click(within(sheet).getByRole("button", { name: /5,500원 기록하기/ }));
    expect(onSave).toHaveBeenCalledWith("cafe", 5_500, "커피 대신 집에서", true);
  });
});

describe("홈 화면 입구", () => {
  it("홈의 '영수증 사진으로 자동 채우기'를 누르면 자동 채움 화면이 열려요", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /영수증 사진으로 자동 채우기/ }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("영수증으로 자동 채우기")).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: /앨범에서 고르기/ })).toBeTruthy();
    // 기존 직접 입력 방식도 그대로 남아 있어요
    expect(within(sheet).getByLabelText("아낀 금액")).toBeTruthy();
  });
});
