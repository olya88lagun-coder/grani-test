import { describe, expect, it } from "vitest";
import { ARTICLE_TEST_CTA, articleTestIntent, splitForInlineCta } from "./article-layout";

describe("splitForInlineCta", () => {
  it("puts the call to action before the third section, after the reader is engaged", () => {
    const body = "Вступление.\n\n## Первый\n\nА.\n\n## Второй\n\nБ.\n\n## Третий\n\nВ.";
    expect(splitForInlineCta(body)).toEqual(["Вступление.\n\n## Первый\n\nА.\n\n## Второй\n\nБ.", "## Третий\n\nВ."]);
  });

  it("falls back to the second section in a short article", () => {
    expect(splitForInlineCta("Вступление.\n\n## Первый\n\nА.\n\n## Второй\n\nБ.")).toEqual(["Вступление.\n\n## Первый\n\nА.", "## Второй\n\nБ."]);
  });

  it("leaves an article without sections whole", () => {
    expect(splitForInlineCta("Только текст.")).toBeNull();
  });
});

describe("articleTestIntent", () => {
  it.each([
    "sovmestimost-par", "sovmestimost-tipov", "test-sovmestimosti-dlya-dvoikh",
    "sovmestimost-na-svidaniyah", "big-five-v-otnosheniyah", "kak-ponyat-partnera",
    "raznye-tempy-v-pare", "dengi-v-pare",
  ])("keeps %s connected to the pair landing even without its category", (slug) => {
    expect(ARTICLE_TEST_CTA[articleTestIntent(slug)].href).toBe("/compatibility");
  });
  it("routes relationship articles to the comparison and keeps distinct tests distinct", () => {
    expect(ARTICLE_TEST_CTA[articleTestIntent("kak-menya-vidyat", "Отношения")].href).toBe("/friends");
    expect(ARTICLE_TEST_CTA[articleTestIntent("druzhba-i-cherty", "Отношения")].href).toBe("/friends");
    expect(articleTestIntent("another", "Отношения")).toBe("pair");
    expect(ARTICLE_TEST_CTA[articleTestIntent("temperament", "Отношения")].href).toBe("/temperament");
    expect(ARTICLE_TEST_CTA[articleTestIntent("ipip-50", "Методика")].href).toBe("/test");
  });
});
