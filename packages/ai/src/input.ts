import {
  CHAPTER_KINDS,
  compatibilityLevel,
  compatibilityScore,
  pairVariants,
  TRAITS,
  TYPE_TRAITS,
  traitLevel,
  typeName,
  type ChapterKind,
  type FriendComparison,
  type PairVariant,
  type Stability,
  type Trait,
  type TraitLevel,
  type TraitScores,
  type TypeCode,
} from "@grani/core";
import {
  CHAPTER_SECTIONS,
  CHAPTER_TITLES,
  compatibilityTexts,
  pairBlock,
  PAIR_SECTIONS,
  stabilityText,
  TRAIT_LABELS,
  traitBlock,
  typeTexts,
  type Library,
  type PairSection,
} from "@grani/content";

export type TraitFact = { trait: Trait; label: string; score: number; level: TraitLevel };
export type PersonalFacts = { typeCode: TypeCode; typeName: string; stability: Stability; traits: readonly TraitFact[] };
export type PersonalScores = { scores: TraitScores; typeCode: TypeCode; stability: Stability };

const FULL_SECTIONS = ["strengths", "blind_spots", "work", "conflict", "stress"] as const;
type FullSection = (typeof FULL_SECTIONS)[number];

export type FriendFact = { trait: Trait; label: string; self: number; friends: number; diff: number; notable: boolean };
export type PairFact = { trait: Trait; label: string; a: number; b: number; variant: PairVariant };

export type ReportInput =
  | { kind: "full"; facts: PersonalFacts; blocks: { typeShort: string; stability: string; traits: Record<Trait, Record<FullSection, string>> } }
  | { kind: ChapterKind; facts: PersonalFacts; blocks: { chapter: string; traits: Record<Trait, string> } }
  | { kind: "friends"; facts: PersonalFacts; friends: { count: number; traits: readonly FriendFact[] } }
  | { kind: "pair"; pair: { score: number; levelPhrase: string; traits: readonly PairFact[] }; blocks: Record<PairSection, Record<Trait, string>> };

const MIDDLE = 50;

// Чем дальше балл от середины, тем ярче черта; при равенстве сохраняется порядок TRAITS (сортировка устойчивая)
export function byPronounced<T extends { score: number }>(items: readonly T[]): T[] {
  return [...items].sort((x, y) => Math.abs(y.score - MIDDLE) - Math.abs(x.score - MIDDLE));
}

const perTrait = <V>(value: (trait: Trait) => V) => Object.fromEntries(TRAITS.map((trait) => [trait, value(trait)])) as Record<Trait, V>;

export function personalFacts(result: PersonalScores): PersonalFacts {
  return {
    typeCode: result.typeCode,
    // Общая форма названия: пол в модель не передаётся
    typeName: typeName(result.typeCode, null),
    stability: result.stability,
    traits: TRAITS.map((trait) => ({ trait, label: TRAIT_LABELS[trait], score: result.scores[trait], level: traitLevel(result.scores[trait]) })),
  };
}

/** Model-facing facts only: don't leak a forced pole from a borderline score. */
export function modelPersonalFacts(facts: PersonalFacts) {
  const borderlineType = facts.traits.some((fact) => fact.trait !== "stability" && fact.level === "borderline");
  const borderlineStability = facts.traits.some((fact) => fact.trait === "stability" && fact.level === "borderline");
  return {
    ...facts,
    ...(borderlineType ? { typeCode: undefined, typeName: undefined } : {}),
    ...(borderlineStability ? { stability: undefined } : {}),
  };
}

// Код типа делит шкалу в точке 50, но в диапазоне 45–55 нет выраженного полюса.
// Не передаём модели (и запасному отчёту) категоричный текст типа, если хотя бы
// одна из образующих его шкал находится на границе.
function personalTypeText(library: Library, result: PersonalScores, facts: PersonalFacts): string {
  if (TYPE_TRAITS.every((trait) => traitLevel(result.scores[trait]) !== "borderline")) return typeTexts(library, result.typeCode).short;
  const groups = ["high", "low", "borderline"] as const;
  const labels = { high: "Выше середины", low: "Ниже середины", borderline: "Вблизи середины" } as const;
  const lines = groups.flatMap((level) => {
    const traits = facts.traits.filter((fact) => fact.trait !== "stability" && fact.level === level);
    return traits.length ? [`${labels[level]}: ${traits.map((fact) => `${fact.label} — ${fact.score}/100`).join(", ")}.`] : [];
  });
  return ["Название типа — условный ориентир. В твоих ответах есть шкалы без явно выраженного полюса, поэтому важнее сочетание отдельных черт, а не тип целиком.", ...lines, "Черты в середине шкалы могут проявляться по-разному в зависимости от ситуации; наблюдай, в каких обстоятельствах тебе ближе каждый из полюсов."].join("\n\n");
}

function personalStabilityText(library: Library, result: PersonalScores): string {
  if (traitLevel(result.scores.stability) !== "borderline") return stabilityText(library, result.stability);
  return `Эмоциональная устойчивость — ${result.scores.stability}/100, вблизи середины шкалы. По ответам нельзя уверенно отнести тебя ни к спокойному, ни к чувствительному полюсу. В разных обстоятельствах реакция на нагрузку может различаться. Попробуй замечать, какие ситуации требуют паузы, а в каких легче сохранять спокойствие.`;
}

export function buildPersonalInput(library: Library, kind: "full" | ChapterKind, result: PersonalScores): ReportInput {
  const facts = personalFacts(result);
  const level = (trait: Trait) => traitLevel(result.scores[trait]);
  if (kind === "full") {
    return {
      kind,
      facts,
      blocks: {
        typeShort: personalTypeText(library, result, facts),
        stability: personalStabilityText(library, result),
        traits: perTrait((trait) => Object.fromEntries(FULL_SECTIONS.map((section) => [section, traitBlock(library, trait, level(trait), section)])) as Record<FullSection, string>),
      },
    };
  }
  return { kind, facts, blocks: { chapter: CHAPTER_TITLES[kind], traits: perTrait((trait) => traitBlock(library, trait, level(trait), CHAPTER_SECTIONS[kind])) } };
}

export function buildFriendsInput(result: PersonalScores, comparison: FriendComparison): ReportInput {
  return {
    kind: "friends",
    facts: personalFacts(result),
    friends: {
      count: comparison.friendsCount,
      traits: TRAITS.map((trait) => ({ trait, label: TRAIT_LABELS[trait], ...comparison.traits[trait] })),
    },
  };
}

export function buildPairInput(library: Library, a: TraitScores, b: TraitScores): ReportInput {
  const variants = pairVariants(a, b);
  const score = compatibilityScore(a, b);
  return {
    kind: "pair",
    pair: {
      score,
      levelPhrase: compatibilityTexts(library, compatibilityLevel(score)).phrase,
      traits: TRAITS.map((trait) => ({ trait, label: TRAIT_LABELS[trait], a: a[trait], b: b[trait], variant: variants[trait] })),
    },
    blocks: Object.fromEntries(
      PAIR_SECTIONS.map((section) => [section, perTrait((trait) => pairBlock(library, trait, variants[trait], section))]),
    ) as Record<PairSection, Record<Trait, string>>,
  };
}

export const ALL_PERSONAL_KINDS: readonly ("full" | ChapterKind)[] = ["full", ...CHAPTER_KINDS];
