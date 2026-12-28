import { getLibrary } from "@grani/content/data";
import { stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { describe, expect, test } from "vitest";
import { buildPersonalInput, type PersonalScores } from "./input";
import { buildPrompt } from "./prompt";
import { buildEditorialPortraitPrompt } from "./portrait-editorial";
import { partSeeds, validateSituations } from "./chapter-cards";
import { buildLifePrompt } from "./life-editorial";
import { sampleSituation } from "./testing";

const library = getLibrary();
function context(scores: TraitScores) {
  const result: PersonalScores = { scores, typeCode: typeCodeOf(scores), stability: stabilityOf(scores) };
  return { library, result };
}
const neutral = context({ openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, stability: 50 });
const mixed = context({ openness: 85, conscientiousness: 90, extraversion: 25, agreeableness: 35, stability: 65 });
const prompts = (ctx: typeof neutral) => [
  buildPrompt(buildPersonalInput(library, "full", ctx.result)),
  buildEditorialPortraitPrompt(ctx.result),
  buildLifePrompt("situations_a", ctx.result),
];

describe("live quality regression", () => {
  test("neutral results never send an arbitrary type or stability label to the model", () => {
    for (const prompt of prompts(neutral)) {
      const facts = JSON.parse(prompt.user).facts;
      expect(facts).not.toHaveProperty("typeCode");
      expect(facts).not.toHaveProperty("typeName");
      expect(facts).not.toHaveProperty("stability");
      expect(facts.traits.map((t: { score: number }) => t.score)).toEqual([50, 50, 50, 50, 50]);
      expect(prompt.system).toContain("Середина шкалы не доказывает");
      expect(prompt.system).toContain("Балл отражает склонность, а не навык");
    }
  });
  test("a mixed profile preserves its actual scores and non-borderline labels", () => {
    for (const prompt of prompts(mixed)) {
      const facts = JSON.parse(prompt.user).facts;
      expect(facts.typeCode).toBe(mixed.result.typeCode);
      expect(facts.stability).toBe(mixed.result.stability);
      expect(facts.traits.map((t: { score: number }) => t.score)).toEqual([85, 90, 25, 35, 65]);
    }
  });
  test("life cards reject explicit references to a different trait, even on the final attempt", () => {
    const seeds = partSeeds("life", "situations_a");
    const cards = seeds.map(sampleSituation);
    cards[0] = { ...cards[0]!, why: "Низкая экстраверсия сама по себе не объясняет скорость обработки информации.", traits: ["openness", "conscientiousness"] };
    const raw = JSON.stringify({ situations: cards });
    const guard = { blocks: [], checkTraitReferences: true };
    expect(validateSituations(raw, seeds.map((s) => s.id), guard, true)).toMatchObject({ ok: false, reason: "traits" });
    cards[0] = { ...cards[0]!, why: "Открытость опыту связана с выбором нового подхода; если порядок важен, проверь оба варианта на маленькой задаче." };
    expect(validateSituations(JSON.stringify({ situations: cards }), seeds.map((s) => s.id), guard, true).ok).toBe(true);
  });
});
