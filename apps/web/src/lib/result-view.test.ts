import { ALL_TYPE_CODES, type TraitScores } from "@grani/core";
import { typeTexts } from "@grani/content";
import { getLibrary } from "@grani/content/data";
import { describe, expect, test } from "vitest";
import { TRAIT_LABELS, buildResultView, typeKeywords } from "./result-view";

const scores: TraitScores = { openness: 80, conscientiousness: 30, extraversion: 50, agreeableness: 62, stability: 40 };
const result = { typeCode: "+-++" as const, stability: "sensitive" as const, scores };

describe("buildResultView", () => {
  test("uses the gendered type name when gender is known", () => {
    expect(buildResultView(getLibrary(), result, "female").name).toBe("Искра");
    expect(buildResultView(getLibrary(), { ...result, typeCode: "++-+" }, "female").name).toBe("Созидательница");
    expect(buildResultView(getLibrary(), { ...result, typeCode: "++-+" }, null).name).toBe("Созидатель");
  });

  test("maps the type code to its directory and texts", () => {
    const view = buildResultView(getLibrary(), result, null);
    expect(view.dir).toBe("pmpp");
    expect(view.profileNotice).toContain("Часть шкал близка к середине.");
    expect(view.shortText).not.toBe(typeTexts(getLibrary(), "+-++").short);
    expect(buildResultView(getLibrary(), { ...result, scores: { ...scores, extraversion: 80 } }, null).shortText).toBe(typeTexts(getLibrary(), "+-++").short);
    expect(view.stabilityTag).toBe("Чувствительность");
    expect(view.stabilityText).toBe(getLibrary().stability.sensitive);
  });

  test("lists five scales in trait order with labels and level texts", () => {
    const view = buildResultView(getLibrary(), result, null);
    expect(view.scales.map((scale) => scale.label)).toEqual(Object.values(TRAIT_LABELS));
    const extraversion = view.scales.find((scale) => scale.trait === "extraversion");
    expect(extraversion).toMatchObject({ score: 50, borderline: true });
    expect(extraversion?.text).toBe(getLibrary().traits.extraversion.borderline.strengths);
    const openness = view.scales.find((scale) => scale.trait === "openness");
    expect(openness).toMatchObject({ score: 80, borderline: false, text: getLibrary().traits.openness.high.strengths });
  });

  test("labels a calm result", () => {
    expect(buildResultView(getLibrary(), { ...result, stability: "calm" }, null).stabilityTag).toBe("Спокойствие");
  });

  test("names the four poles of the type in trait order", () => {
    expect(buildResultView(getLibrary(), result, null).keywords).toEqual(["Любопытство", "Спонтанность", "Теплота"]);
  });
});

describe("typeKeywords", () => {
  test("gives every type four distinct words that follow its code", () => {
    expect(typeKeywords("++++")).toEqual(["Любопытство", "Системность", "Общительность", "Теплота"]);
    expect(typeKeywords("----")).toEqual(["Практичность", "Спонтанность", "Сосредоточенность", "Прямота"]);
    for (const code of ALL_TYPE_CODES) expect(new Set(typeKeywords(code)).size).toBe(4);
  });
});

describe("temperament line", () => {
  test("shows the temperament from extraversion and stability with a link to its page", () => {
    const view = buildResultView(getLibrary(), { ...result, scores: { ...scores, extraversion: 80, stability: 80 } }, null);
    expect(view.temperament).toEqual({ name: "Сангвиник", path: "/temperament/sangvinik" });
  });

  test("does not assign a temperament when either relevant score is near the middle", () => {
    expect(buildResultView(getLibrary(), result, null).temperament).toBeNull();
    expect(buildResultView(getLibrary(), { ...result, scores: { ...scores, extraversion: 80, stability: 50 } }, null).temperament).toBeNull();
  });

  test("all-middle scores avoid definitive type, tag and stability statements", () => {
    const view = buildResultView(getLibrary(), { typeCode: "++++", stability: "calm", scores: { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, stability: 50 } }, null);
    expect(view.profileNotice).toContain("Все пять шкал");
    expect(view.keywords).toEqual([]);
    expect(view.stabilityTag).toBe("Устойчивость: середина шкалы");
    expect(view.stabilityText).toContain("как спокойные реакции, так и чувствительность");
    expect(view.temperament).toBeNull();
    expect(view.scales.every(scale => scale.score === 50)).toBe(true);
  });

  test("low extraversion and low stability give melancholic", () => {
    const view = buildResultView(getLibrary(), { ...result, scores: { ...scores, extraversion: 20, stability: 20 } }, null);
    expect(view.temperament).toEqual({ name: "Меланхолик", path: "/temperament/melankholik" });
  });
});
