import { chapterSeeds } from "@grani/content";
import { getLibrary } from "@grani/content/data";
import { describe, expect, test, vi } from "vitest";
import type { ChapterCardsContext } from "./chapter-cards";
import { generateChapterCards } from "./generate-chapter";
import { cardsStubWriter, SAMPLE_SCORES, sampleOverview, sampleSituation, sampleChapterAdvice } from "./testing";

const CTX: ChapterCardsContext = { library: getLibrary(), kind: "chapter_money", result: SAMPLE_SCORES };

describe("generateChapterCards", () => {
  test("makes three requests and assembles one chapter", async () => {
    const stub = cardsStubWriter();

    const result = await generateChapterCards(stub, CTX);

    expect(stub.calls).toHaveLength(3);
    expect(result?.attempts).toBe(1);
    expect(result?.sections.situations).toHaveLength(6);
    expect(result?.sections.version).toBe(2);
  });

  test("rejects attempts to inject personal conclusions and reconstructs them from facts", async () => {
    const invalid = JSON.stringify({...sampleOverview(),others_see:"Близкие замечают надёжность: договорённости помнятся."});
    const stub = cardsStubWriter({overview:[invalid]});
    const result = await generateChapterCards(stub,CTX);
    expect(result?.attempts).toBe(2);
    expect(stub.calls).toHaveLength(4);
    expect(result?.sections.others_see).not.toContain("договорённости помнятся");
  });

  test("never forgives an unsupported assertion inside advice", async () => {
    const invalid = JSON.stringify({traps:[{trap:"Стресс сильнее всего связан с однообразием и хаосом",instead:sampleOverview().traps[0]!.instead},...sampleOverview().traps.slice(1)]});
    expect(await generateChapterCards(cardsStubWriter({overview:[invalid,invalid]}),CTX,{attempts:2})).toBeNull();
  });

  test("retries a part that came back broken without repeating the other parts", async () => {
    const log = vi.fn();
    const stub = cardsStubWriter({ overview: ["не json"] });

    const result = await generateChapterCards(stub, CTX, { log });

    expect(result?.attempts).toBe(2);
    expect(stub.calls).toHaveLength(4);
    expect(log).toHaveBeenCalledWith("chapter part rejected", expect.objectContaining({ part: "overview", attempt: 1, reason: "not_json" }));
  });

  test("a rejection for a wrong schema is logged with the fields at fault", async () => {
    const log = vi.fn();
    const stub = cardsStubWriter({ situations_b: ["{}", "{}", "{}", "{}", "{}"] });

    await generateChapterCards(stub, CTX, { log });

    expect(log).toHaveBeenCalledWith("chapter part rejected", expect.objectContaining({ part: "situations_b", reason: "schema", detail: expect.stringContaining("situations") }));
  });

  test("asks the second group again when its advice repeats the first group", async () => {
    const [a, b] = [chapterSeeds("chapter_money").slice(0, 3), chapterSeeds("chapter_money").slice(3)];
    const repeating = JSON.stringify({ situations: b.map((seed, index) => ({ ...sampleChapterAdvice(seed), ...(index === 0 ? { do: sampleSituation(a[0]!).do } : {}) })) });
    const log = vi.fn();
    const stub = cardsStubWriter({ situations_b: [repeating] });

    const result = await generateChapterCards(stub, CTX, { log });

    expect(stub.calls).toHaveLength(4);
    expect(new Set(result?.sections.situations.map((card) => card.do)).size).toBe(6);
    expect(log).toHaveBeenCalledWith("chapter part repeats another", expect.objectContaining({ part: "situations_b" }));
  });

  test("asks the overview again when its way-outs repeat the advice of the cards", async () => {
    const seeds = chapterSeeds("chapter_money");
    const first = sampleSituation(seeds[0]!).do;
    const base = sampleOverview();
    const repeating = JSON.stringify({ traps: [{ ...base.traps[0]!, instead: first }, base.traps[1]!, base.traps[2]!] });
    const log = vi.fn();
    const stub = cardsStubWriter({ overview: [repeating] });

    const result = await generateChapterCards(stub, CTX, { log });

    expect(stub.calls).toHaveLength(4);
    expect(result?.sections.traps.map((trap) => trap.instead)).not.toContain(first);
    expect(log).toHaveBeenCalledWith("chapter part repeats another", expect.objectContaining({ part: "overview" }));
  });

  test("the next request carries a style correction, and the final attempt never forgives a gendered phrase", async () => {
    const bad = JSON.stringify({traps:[{trap:"Ты щедр к людям, но тревожишься из-за неожиданных трат",instead:sampleOverview().traps[0]!.instead},...sampleOverview().traps.slice(1)]});
    const stub=cardsStubWriter({overview:[bad]});
    expect(await generateChapterCards(stub,CTX)).not.toBeNull();
    const second=stub.calls.filter(c=>JSON.parse(c.user).seeds.length===0)[1]!;
    expect(JSON.parse(second.user).fix).toContain("ты щедр");
    expect(await generateChapterCards(cardsStubWriter({overview:[bad,bad]}),CTX,{attempts:2})).toBeNull();
  });

  test("gives every part five attempts before the chapter falls back", async () => {
    const stub = cardsStubWriter({ situations_a: ["{}", "{}", "{}", "{}"] });

    const result = await generateChapterCards(stub, CTX);

    expect(result?.attempts).toBe(5);
    expect(stub.calls).toHaveLength(7);
  });

  test("returns null when a part keeps failing, so the caller falls back", async () => {
    const stub = cardsStubWriter({ situations_b: ["{}", "{}", "{}", "{}", "{}"] });

    expect(await generateChapterCards(stub, CTX)).toBeNull();
  });

  test("a hanging part ends in null instead of a half-finished chapter", async () => {
    const stub = cardsStubWriter({ situations_a: ["hang", "hang", "hang", "hang", "hang"] });

    expect(await generateChapterCards(stub, CTX, { timeoutMs: 20 })).toBeNull();
  });

  test("a model error counts as an attempt", async () => {
    const stub = cardsStubWriter({ situations_a: [new Error("503")] });

    const result = await generateChapterCards(stub, CTX);

    expect(result?.attempts).toBe(2);
  });

  test("themes in the wrong order are never accepted, so no chapter is saved", async () => {
    const reversed = JSON.stringify({ situations: [...chapterSeeds("chapter_money").slice(0, 3)].reverse().map(sampleChapterAdvice) });
    const stub = cardsStubWriter({ situations_a: [reversed, reversed, reversed, reversed, reversed] });

    expect(await generateChapterCards(stub, CTX)).toBeNull();
  });
});
