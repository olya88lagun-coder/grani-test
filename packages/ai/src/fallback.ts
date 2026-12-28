import { editorialFull } from "./editorial-guidance";
import { type Trait } from "@grani/core";
import { socialFallback } from "./social-editorial";
import { byPronounced, type PersonalFacts, type ReportInput } from "./input";
import type { ChapterTextSections, FullSections, ReportSections } from "./sections";
import type { ReportKind } from "@grani/core";

const ADVICE_MARKER = "Что помогает:";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const paragraphs = (block: string) => block.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
const firstParagraph = (block: string) => paragraphs(block)[0] ?? block.trim();

function advice(block: string): string {
  const found = paragraphs(block).find((part) => part.startsWith(ADVICE_MARKER));
  return capitalize((found ?? paragraphs(block).at(-1) ?? block).replace(ADVICE_MARKER, "").trim());
}


const ordered = (facts: PersonalFacts): Trait[] => byPronounced(facts.traits).map((fact) => fact.trait);

function full(input: Extract<ReportInput, { kind: "full" }>): FullSections {
  return editorialFull(input.facts);
}

function chapter(input: Extract<ReportInput, { kind: `chapter_${string}` }>): ChapterTextSections {
  const top = ordered(input.facts);
  return {
    text: top.map((trait) => firstParagraph(input.blocks.traits[trait])).join("\n\n"),
    tips: [...new Set(top.map((trait) => advice(input.blocks.traits[trait])))],
  };
}

export function fallbackSections(input: ReportInput): ReportSections[ReportKind] {
  if (input.kind === "full") return full(input);
  if (input.kind === "friends" || input.kind === "pair") return socialFallback(input);
  return chapter(input);
}
