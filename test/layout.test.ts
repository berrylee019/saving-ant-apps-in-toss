import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * 홈 목표 카드의 '목표 금액 변경' 버튼이 좁은 화면(360px대)에서
 * 마지막 글자 '경'이 다음 줄로 넘어가지 않도록 하는 스타일을 지켜요.
 * (앱인토스 심사 피드백으로 고친 부분 — 실수로 지워지면 여기서 잡혀요)
 */
const css = readFileSync(fileURLToPath(new URL("../src/styles.css", import.meta.url)), "utf-8");

function ruleBody(selector: string): string {
  // 중첩 없는 단순 선택자 규칙 하나의 본문을 꺼내요.
  const index = css.indexOf(`${selector} {`);
  expect(index, `${selector} 규칙이 styles.css에 있어야 해요`).toBeGreaterThan(-1);
  const start = css.indexOf("{", index);
  const end = css.indexOf("}", start);
  return css.slice(start + 1, end);
}

describe("홈 목표 카드 레이아웃", () => {
  it("'목표 금액 변경' 버튼은 어떤 폭에서도 한 줄로 보여요", () => {
    const body = ruleBody(".goal-info .btn");
    expect(body).toContain("white-space: nowrap");
    expect(body).toContain("word-break: keep-all");
    expect(body).toContain("flex-shrink: 0");
  });

  it("화면이 좁으면 도넛이 줄어들어 버튼 자리를 비켜 줘요", () => {
    const wrap = ruleBody(".donut-wrap");
    expect(wrap).toContain("max-width: 52%");

    const donut = ruleBody(".donut");
    expect(donut).toContain("width: 100%");
    expect(donut).toContain("aspect-ratio: 1 / 1");
  });
});
