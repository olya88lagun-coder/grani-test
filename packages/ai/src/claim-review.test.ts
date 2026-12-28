import { describe, expect, test } from "vitest";
import { claimFeedback, reviewClaims } from "./claim-review";
import { personalFacts } from "./input";
import { SAMPLE_SCORES } from "./testing";

const facts = personalFacts(SAMPLE_SCORES).traits;
const examples = [
  ["Высокая добросовестность подталкивает к учёту и накоплениям.", "money_habit"],
  ["Низкая экстраверсия располагает сначала обдумать возражение.", "thinking_speed"],
  ["Стресс сильнее всего связан с однообразием, хаосом и новизной.", "stress_cause"],
  ["Близкие замечают надёжность: договорённости помнятся, планы не рассыпаются.", "observer_fact"],
  ["Вам обоим важен комфорт дома.", "pair_values"],
  ["Друзья видят тебя объективнее.", "friends_truth"],
  ["По ответам видно, что с деньгами тебе ближе осознанный учёт и планирование крупных трат.", "money_habit"],
  ["Стресс копится там, где много контроля и мало тишины и новизны.", "stress_cause"],
  ["Близкие видят, что в общих тратах тебе важно заранее понимать правила.", "observer_fact"],
  ["Высокая добросовестность обычно тянет к бюджету.", "money_habit"],
  ["Со стороны разговор с тобой выглядит так: аргументы по делу.", "observer_fact"],
] as const;

describe("editorial claim review", () => {
  test.each(examples)("rejects %s", (text, code) => {
    expect(reviewClaims([{ path: "summary", text }])).toContainEqual({ path: "summary", code });
  });
  test.each([
    "Если вам обоим важен комфорт дома, обсудите, что это значит.",
    "Обсудите, что каждый считает комфортом дома.",
    "Проверь, что ближе: пауза перед ответом или короткий разговор.",
    "Нельзя считать, что друзья видят тебя объективнее.",
    "По ответам неясно, что ближе: активный контакт или уединение.",
    "Низкая открытость опыту в ответах — ориентир для сравнения подходов.",
  ])("allows %s", text => {
    expect(reviewClaims([{ path: "summary", text }], facts)).toEqual([]);
  });
  test("checks stated poles against scores", () => {
    expect(reviewClaims([{ path: "why", text: "Высокая экстраверсия заметна в ответах." }], facts)).toContainEqual({ path: "why", code: "borderline_pole" });
    expect(reviewClaims([{ path: "why", text: "Высокая открытость опыту заметна в ответах." }], facts)).toContainEqual({ path: "why", code: "wrong_pole" });
  });
  test("does not excuse a later claim using an earlier conditional", () => {
    expect(reviewClaims([{ path: "summary", text: "Если тема важна, обсудите её. Вам обоим важен комфорт." }])).toEqual([{ path: "summary", code: "pair_values" }]);
  });
  test("feedback names fields and codes without echoing personal text", () => {
    const result = claimFeedback(reviewClaims([{ path: "summary", text: examples[2][0] }]));
    expect(result.detail).toBe("summary:stress_cause");
    expect(result.hint).not.toContain(examples[2][0]);
  });
});
