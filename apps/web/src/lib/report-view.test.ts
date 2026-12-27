import { samplePortrait, sampleSituation } from "@grani/ai/testing";
import { lifeSeeds, portraitSeeds } from "@grani/content";
import { getLibrary } from "@grani/content/data";
import type { ReportRecord } from "@grani/db";
import { describe, expect, test } from "vitest";
import { buildPersonalInput, fallbackSections } from "@grani/ai";
import { buildReportPageView, buildReportPreview } from "./report-view";

const RESULT = { scores: { openness: 80, conscientiousness: 40, extraversion: 70, agreeableness: 65, stability: 50 }, typeCode: "+-++", stability: "calm" } as const;

const report = (kind: ReportRecord["kind"], sections: unknown): ReportRecord => ({
  id: `${kind}-id`,
  resultId: "r1",
  pairId: null,
  kind,
  sections,
  source: "fallback",
  createdAt: new Date(),
});
const FULL = fallbackSections(buildPersonalInput(getLibrary(), "full", RESULT));
const MONEY = fallbackSections(buildPersonalInput(getLibrary(), "chapter_money", RESULT));

describe("buildReportPreview", () => {
  test("does not preview a categorical type portrait when all five scores are near the middle", () => {
    const preview = buildReportPreview(getLibrary(), { ...RESULT, scores: { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, stability: 50 } });
    expect(preview[0]!.teaser).toContain("разные стороны");
    expect(preview[0]!.teaser.length).toBeLessThanOrEqual(121);
  });
  test("shows the section titles with a short real beginning", () => {
    const preview = buildReportPreview(getLibrary(), RESULT);

    expect(preview.map((section) => section.title)).toEqual(["Портрет", "Сильные стороны", "Слепые зоны", "Инструкция по применению меня", "Как меня видят другие"]);
    for (const section of preview) expect(section.teaser.length).toBeLessThanOrEqual(121);
    expect(preview[0]!.teaser).not.toMatch(/\.…$/);
  });
});

describe("buildReportPageView", () => {
  test("a fresh purchase is being prepared, friends are counted", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [], friendsCount: 1 });

    expect(view).toMatchObject({ full: null, friends: { state: "waiting", counter: "Ответили 1 из 3" }, bundle: { price: "249 ₽" }, preparing: true });
    expect(view.chapters.map((chapter) => chapter.state)).toEqual(["available", "available", "available", "available"]);
  });

  test("ready sections, a bought chapter and the friends section", () => {
    const view = buildReportPageView({
      owned: ["full", "chapter_money"],
      reports: [report("full", FULL), report("chapter_money", MONEY), report("friends", { text: "т".repeat(300) })],
      friendsCount: 3,
    });

    expect(view.full).toEqual(FULL);
    expect(view.friends).toEqual({ state: "ready", text: "т".repeat(300) });
    expect(view.chapters[0]).toMatchObject({ kind: "chapter_money", state: "ready" });
    expect(view.chapters[1]).toEqual({ kind: "chapter_conflict", title: "Конфликты", state: "available", price: "99 ₽" });
    expect(view.bundle).toBeNull();
    expect(view.preparing).toBe(false);
  });

  test("the bundle prepares all chapters, three friends without a text mean preparing", () => {
    const view = buildReportPageView({ owned: ["full", "chapters_all"], reports: [report("full", FULL)], friendsCount: 4 });

    expect(view.chapters.every((chapter) => chapter.state === "preparing")).toBe(true);
    expect(view.friends).toEqual({ state: "preparing" });
    expect(view.preparing).toBe(true);
  });
});

describe("life cards in the page view", () => {
  const LIFE = { version: 1, situations: lifeSeeds().map(sampleSituation) };

  test("the owner of the full report sees the cards", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [report("life", LIFE)], friendsCount: 0 });

    expect(view.life?.situations).toHaveLength(5);
  });

  test("without the full report a stored life report stays hidden", () => {
    const view = buildReportPageView({ owned: [], reports: [report("life", LIFE)], friendsCount: 0 });

    expect(view.life).toBeNull();
  });

  test("a damaged life report is ignored", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [report("life", { version: 2 })], friendsCount: 0 });

    expect(view.life).toBeNull();
  });

  test("waiting for the cards never keeps the page refreshing", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [report("full", FULL)], friendsCount: 0 });

    expect(view.life).toBeNull();
    expect(view.preparing).toBe(false);
  });
});

describe("portrait blocks in the page view", () => {
  const PORTRAIT = { version: 1, headline: samplePortrait().headline, blocks: samplePortrait().blocks.map((block, index) => ({ ...block, title: portraitSeeds()[index]!.title })) };

  test("the owner of the full report sees the blocks", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [report("portrait", PORTRAIT)], friendsCount: 0 });

    expect(view.portrait?.blocks).toHaveLength(5);
  });

  test("without the full report a stored portrait stays hidden", () => {
    const view = buildReportPageView({ owned: [], reports: [report("portrait", PORTRAIT)], friendsCount: 0 });

    expect(view.portrait).toBeNull();
  });

  test("a damaged portrait is ignored", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [report("portrait", { version: 2 })], friendsCount: 0 });

    expect(view.portrait).toBeNull();
  });

  test("waiting for the blocks never keeps the page refreshing", () => {
    const view = buildReportPageView({ owned: ["full"], reports: [report("full", FULL)], friendsCount: 0 });

    expect(view.portrait).toBeNull();
    expect(view.preparing).toBe(false);
  });
});
