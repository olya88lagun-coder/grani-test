import { buildPersonalInput, fallbackSections, parseSections, type ChapterSections, type FullSections, type LifeSections, type PersonalScores, type PortraitSections } from "@grani/ai";
import { CHAPTER_TITLES, TRAIT_LABELS, type Library } from "@grani/content";
import { canBuy, CHAPTER_KINDS, isBorderline, TRAITS, formatRub, MIN_FRIENDS, PRODUCT_PRICES, unlockedKinds, type ChapterKind, type Product } from "@grani/core";
import type { ReportRecord } from "@grani/db";
import { profileReading } from "./guest-big-five-result";
import { friendsCounter } from "./friends-view";
import { parseLifeReport } from "./life-report";
import { parsePortraitReport } from "./portrait-report";

export const REPORT_DISCLAIMER = "Материалы для самопознания, не психологическая и не медицинская диагностика.";

export type PreviewSection = { title: string; teaser: string };
export type ChapterView =
  | { kind: ChapterKind; title: string; state: "ready"; sections: ChapterSections }
  | { kind: ChapterKind; title: string; state: "preparing" }
  | { kind: ChapterKind; title: string; state: "available"; price: string };
export type FriendsSectionView = { state: "ready"; text: string } | { state: "preparing" } | { state: "waiting"; counter: string };
export type ReportPageView = {
  full: FullSections | null;
  friends: FriendsSectionView;
  chapters: readonly ChapterView[];
  life: LifeSections | null;
  portrait: PortraitSections | null;
  bundle: { price: string } | null;
  preparing: boolean;
};

const TEASER_LENGTH = 120;
// Первое предложение целиком, если оно короткое; иначе — обрезка по слову с многоточием
function teaser(text: string): string {
  const sentence = text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
  if (sentence.length <= TEASER_LENGTH) return sentence;
  const cut = sentence.slice(0, TEASER_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:—-]+$/, "")}…`;
}

export function buildReportPreview(library: Library, result: PersonalScores): readonly PreviewSection[] {
  const full = fallbackSections(buildPersonalInput(library, "full", result)) as FullSections;
  const reading = profileReading(TRAITS.map(trait => ({ trait, label: TRAIT_LABELS[trait], score: result.scores[trait], borderline: isBorderline(result.scores[trait]) })));
  return [
    { title: "Портрет", teaser: teaser(reading.lead ?? full.portrait) },
    { title: "Сильные стороны", teaser: teaser(full.strengths[0]!) },
    { title: "Слепые зоны", teaser: teaser(full.blind_spots[0]!.text) },
    { title: "Инструкция по применению меня", teaser: teaser(`Как со мной работать: ${full.manual.work[0]!}`) },
    { title: "Как меня видят другие", teaser: "Появится, когда ответят трое друзей: где их взгляд совпадает с твоим и где расходится." },
  ];
}

export function buildReportPageView(p: { owned: readonly Product[]; reports: readonly ReportRecord[]; friendsCount: number }): ReportPageView {
  const unlocked = unlockedKinds(p.owned);
  const byKind = new Map(p.reports.map((report) => [report.kind, report]));
  const full = byKind.has("full") ? parseSections("full", byKind.get("full")!.sections) : null;

  const friendsText = byKind.has("friends") ? parseSections("friends", byKind.get("friends")!.sections)?.text : undefined;
  const friends: FriendsSectionView = friendsText
    ? { state: "ready", text: friendsText }
    : p.friendsCount >= MIN_FRIENDS
      ? { state: "preparing" }
      : { state: "waiting", counter: friendsCounter(p.friendsCount) };

  const chapters = CHAPTER_KINDS.map((kind): ChapterView => {
    const title = CHAPTER_TITLES[kind];
    const sections = byKind.has(kind) ? parseSections(kind, byKind.get(kind)!.sections) : null;
    if (sections) return { kind, title, state: "ready", sections };
    if (unlocked.has(kind)) return { kind, title, state: "preparing" };
    return { kind, title, state: "available", price: formatRub(PRODUCT_PRICES[kind]) };
  });

  // Карточки и блоки «Портрета» открыты вместе с полным разбором; повреждённый отчёт равен отсутствующему. На «готовим» они не влияют
  const life = unlocked.has("life") ? parseLifeReport(byKind.get("life")) : null;
  const portrait = unlocked.has("portrait") ? parsePortraitReport(byKind.get("portrait")) : null;

  return {
    full,
    friends,
    chapters,
    life,
    portrait,
    bundle: canBuy("chapters_all", p.owned) ? { price: formatRub(PRODUCT_PRICES.chapters_all) } : null,
    preparing: full === null || friends.state === "preparing" || chapters.some((chapter) => chapter.state === "preparing"),
  };
}
