import { getLibrary } from "@grani/content/data";
import { expect, test } from "vitest";
import { buildPairInput, buildPersonalInput } from "./input";
import { buildPrompt } from "./prompt";

const RESULT = { scores: { openness: 80, conscientiousness: 40, extraversion: 70, agreeableness: 65, stability: 50 }, typeCode: "+-++", stability: "calm" } as const;

test("the personal instruction speaks to «ты», forbids new facts and describes the JSON shape", () => {
  const prompt = buildPrompt(buildPersonalInput(getLibrary(), "full", RESULT));

  expect(prompt.system).toContain("на «ты»");
  expect(prompt.system).toContain("не добавляй фактов");
  expect(prompt.system).toContain('"tips"');
  expect(prompt.system).toContain("borderline (45–55)");
  expect(prompt.system).toContain("приоритет у баллов и уровней");
  expect(prompt.system).toContain("выполнимое действие в конкретной ситуации");
  expect(JSON.parse(prompt.user).facts.typeName).toBe("Искра");
});

// YandexGPT копирует число элементов из примера: с одним объектом в blind_spots возвращал одну зону, и схема отклоняла ответ
test("the full instruction shows several blind spots and states list sizes outside the examples", () => {
  const prompt = buildPrompt(buildPersonalInput(getLibrary(), "full", RESULT));

  expect(prompt.system).toContain("Ровно 4 объекта");
  expect(JSON.parse(prompt.user).focus).toHaveLength(4);
});

test("every chapter instruction states the tips count outside the example", () => {
  for (const kind of ["chapter_money", "chapter_conflict", "chapter_stress", "chapter_relationships"] as const) {
    expect(buildPrompt(buildPersonalInput(getLibrary(), kind, RESULT)).system).toContain("tips — 3–5");
  }
});

test("the pair instruction speaks to «вы» and lists the five sections", () => {
  const prompt = buildPrompt(buildPairInput(getLibrary(), RESULT.scores, RESULT.scores));

  expect(prompt.system).toContain("на «вы»");
  for (const key of ["similar", "differences", "conflicts", "home_money", "support"]) expect(prompt.system).toContain(`"${key}"`);
});

 test("pair prompts distinguish score similarity from shared values without changing the atlas",()=>{
  const pair=buildPrompt(buildPairInput(getLibrary(),RESULT.scores,RESULT.scores));
  expect(pair.system).toContain("Сходство баллов не равно совпадению ценностей");
  expect(pair.system).toContain("Не перечисляй все пять шкал подряд");
  expect(pair.system).toContain("комфортный дом");
  expect(pair.system).toContain("замени её вопросом или условием");
  expect(pair.system).toContain("без указания пола");
  expect(buildPrompt(buildPersonalInput(getLibrary(),"full",RESULT)).system).not.toContain("Сходство баллов не равно");
});
