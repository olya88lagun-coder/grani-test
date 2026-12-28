import { cardSeeds, cardsSections, cardsTitle, findStopWords, traitBlock, type CardsKind, type ChapterSeed, type Library } from "@grani/content";
import { TRAITS, traitLevel } from "@grani/core";
import { z } from "zod";
import { repeatsAny } from "./chapter-overlap";
import { genderedForms, styleProblems, type StyleProblem } from "./chapter-style";
import { modelPersonalFacts, personalFacts, type PersonalScores } from "./input";
import { COMMON_RULES, type Prompt } from "./prompt";
import { cardsShape, parseChapterCards, sectionStrings, SituationSchema, type ChapterCardsSections } from "./sections";
import { extractJson } from "./validate";
import { claimFeedback, reviewClaims } from "./claim-review";
import { profileEvidence } from "./profile-evidence";
import type { TraitFact } from "./input";

export type ChapterPart = "overview" | "situations_a" | "situations_b";
export const CHAPTER_PARTS: readonly ChapterPart[] = ["overview", "situations_a", "situations_b"];
export type ChapterCardsContext = { library: Library; kind: CardsKind; result: PersonalScores };

const SITUATIONS_PER_PART = 3;
// Оговорок («может», «возможно») на последней попытке разрешено больше: лучше мягкий текст, чем запасной
export const MAX_HEDGES_PER_CARD = 1;
const MAX_HEDGES_OVERVIEW = 2;
export const MAX_HEDGES_PER_CARD_FINAL = 3;
const MAX_HEDGES_OVERVIEW_FINAL = 4;

export function partSeeds(kind: CardsKind, part: ChapterPart): readonly ChapterSeed[] {
  const seeds = cardSeeds(kind);
  if (part === "overview") return [];
  return part === "situations_a" ? seeds.slice(0, SITUATIONS_PER_PART) : seeds.slice(SITUATIONS_PER_PART);
}

// Общие правила письма: те же строки использует и «Портрет»
export const RULE_VOICE = "Пиши по-русски, на «ты», обращаясь к одному человеку.";
export const RULE_GENDER =
  "Текст должен подходить читателю любого пола: не используй формы, которые зависят от рода («ты взял», «я рад», «ты открыт», «я готов»); пиши в настоящем времени и безлично («ты открываешься новому», «мне нужно время», «давай вернёмся к разговору»).";
export const RULE_FIX = "Если во входе есть поле fix, это замечания к твоему прошлому ответу: исправь именно их, остальное сохрани.";
export const RULE_HEDGES = "Не более одной оговорки («может», «возможно», «можно сравнить») на карточку. Это не разрешение утверждать недоказанное: используй условие «если…» или описание выбора «проверь, что ближе…» вместо цепочки оговорок.";

const RULES = [
  ...COMMON_RULES,
  RULE_VOICE,
  RULE_GENDER,
  RULE_FIX,
  "Ситуации — это примеры («например, в разговоре возникла неловкая пауза»), а не факты о читателе: нельзя писать «ты уже…», «у тебя было…», «ты всегда…», «ты никогда…».",
  "«Что сказать» — готовые фразы, которые человек может произнести сразу, без оговорок.",
  RULE_HEDGES,
  "Не пересказывай блоки слово в слово: объясняй, почему так получается, и предлагай одно конкретное действие.",
  "«Что сделать» — своё действие для именно этой ситуации: не копируй советы из blocks и не повторяй действия других карточек; называй срок, сумму или число, если это уместно.",
  "В why объясняй только те черты, которые перечислены в traits и подходят теме из seeds. Не упоминай третью шкалу и не приписывай её эффект другой черте. Если балл в середине, покажи два возможных ответа, а не гарантированный плюс. Не повторяй scene в why.",
  "В do укажи конкретный первый шаг в повелительном наклонении: не «выделить время» или «составь план действий», а, например, «перед встречей выпиши две обязательные задачи, перенеси одну необязательную». Для разных ситуаций выбирай разные механизмы (проверка гипотезы, критерий, готовая фраза, граница, действие с таймером).",
  "Во всех полях say, why и do проверь родовые формы: «мне нужно время» вместо «я готов», «тебе ближе прямой ответ» вместо «ты склонен». Не предполагай биографию читателя.",
];

const OVERVIEW_SHAPE = [
  '{"headline": "главный вывод о человеке в этой сфере, 40–140 знаков",',
  ' "summary": "2–3 предложения о том, как человек обращается с этой сферой, 150–500 знаков",',
  ' "others_see": "какое впечатление может возникнуть у близких и как его уточнить, без утверждений об их наблюдениях, 120–400 знаков",',
  ' "traps": [{"trap": "типичная ловушка, 20–200 знаков", "instead": "что делать вместо, 20–200 знаков"}, {"trap": "…", "instead": "…"}, {"trap": "…", "instead": "…"}]}',
  "Количество ловушек соблюдай строго: traps — ровно 3 объекта.",
].join("\n");

const SITUATIONS_SHAPE = [
  '{"situations": [{"seed": "id темы из seeds", "title": "название ситуации, 10–90 знаков",',
  ' "scene": "пример ситуации, в которой читатель узнает себя, 50–320 знаков",',
  ' "why": "почему так: свяжи одну-две черты читателя, 50–320 знаков",',
  ' "traits": ["openness"], "say": ["1–3 готовые фразы, по 10–160 знаков"],',
  ' "do": "одно конкретное действие, 40–260 знаков"}]}',
  "Дай по одному объекту на каждую тему из seeds, в том же порядке; seed — её id.",
  `traits — только из: ${TRAITS.join(", ")}.`,
].join("\n");

// Для глав один раздел библиотеки на черту, для «В жизни» три раздела подряд
const blocksOf = (ctx: ChapterCardsContext): Record<string, string> =>
  Object.fromEntries(
    TRAITS.map((trait) => [
      trait,
      cardsSections(ctx.kind)
        .map((section) => traitBlock(ctx.library, trait, traitLevel(ctx.result.scores[trait]), section))
        .join("\n\n"),
    ]),
  );

// Готовые тексты библиотеки, которые модель получает на вход: с ними сверяются советы в ответе
export const blockTexts = (ctx: ChapterCardsContext): readonly string[] => Object.values(blocksOf(ctx));

export function buildChapterPartPrompt(part: ChapterPart, ctx: ChapterCardsContext): Prompt {
  const blocks = blocksOf(ctx);
  const seeds = partSeeds(ctx.kind, part).map(({ id, title, focus, traits }) => ({ id, title, focus, traits }));
  return {
    system: [...RULES,
      // Do not change the atlas life-card prompt in this editorial pass.
      ...(ctx.kind.startsWith("chapter_") ? [
        "Пиши естественным литературным русским языком: заголовок — ясная мысль о теме, не сводка шкал; summary раскрывает её на понятном примере. Укажи ограничение нейтрального профиля один раз, а не в каждом поле. Ниже покажи разные возможные решения через условия и наблюдения, не приписывая ни один полюс.",
        "Самопроверка всех полей, включая headline, summary и others_see: привычки, ценности, намерения и события неизвестны. Переформулируй категоричное «ты копишь стресс» в наблюдение «проверь, когда нагрузка становится заметной»; вместо «деньги тебе проще держать в системе» предложи сравнить два способа планирования. Избегай гендерных форм и заключений о том, что читатель или близкие уже делали. Не выводи скорость мышления из экстраверсии, скрытую усталость из устойчивости, отсутствие конфликтов из доброжелательности.",
        "Каждая карточка должна давать отдельную пользу: scene — конкретная бытовая развилка, why — связь с одной или двумя уместными чертами, say — живая короткая реплика, do — проверяемый шаг. Не перечисляй все шкалы, не повторяй заголовок, избегай канцелярита и искусственных метафор.",
        ...(ctx.kind === "chapter_money" ? ["Не выводи финансовые привычки, доход или долговую нагрузку из баллов. Сосредоточься на наблюдении за выбором, правилах обсуждения расходов и планировании; не рекомендуй конкретные вложения или финансовые продукты."] : []),
        ...(ctx.kind === "chapter_conflict" ? ["Не предсказывай ссоры. Различай паузу, границу, уточнение смысла и решение; предложи разные реплики для разных ситуаций."] : []),
        ...(ctx.kind === "chapter_stress" ? ["Не обещай, что один способ восстановления подойдёт всем. Предлагай наблюдать за нагрузкой, сравнивать реакции и выбирать маленький посильный шаг."] : []),
        ...(ctx.kind === "chapter_relationships" ? ["Не определяй стиль привязанности по Big Five. Опиши наблюдаемые различия в потребности в общении, новизне, договорённостях и поддержке."] : []),
      ] : []), `Схема ответа:\n${part === "overview" ? OVERVIEW_SHAPE : SITUATIONS_SHAPE}`].join("\n\n"),
    // Во входе только баллы, уровни, темы и блоки — имён и идентификаторов в нём нет
    user: JSON.stringify({ chapter: cardsTitle(ctx.kind), facts: modelPersonalFacts(personalFacts(ctx.result)), ...(ctx.kind.startsWith("chapter_") ? { evidence: profileEvidence(personalFacts(ctx.result)) } : {}), seeds, blocks }),
  };
}

const OverviewSchema = z.strictObject({ headline: cardsShape.headline, summary: cardsShape.summary, others_see: cardsShape.others_see, traps: cardsShape.traps });
const SituationsSchema = z.strictObject({ situations: z.array(SituationSchema).min(1).max(SITUATIONS_PER_PART) });
export type OverviewPart = z.infer<typeof OverviewSchema>;
export type SituationsPart = z.infer<typeof SituationsSchema>;
export type PartFailure = "not_json" | "schema" | "stop_words" | "style" | "seeds" | "repeat" | "traits" | "claims";
// detail есть у ошибки схемы (пути полей и пределы) и у ошибки стиля (названия нарушений); текста ответа в нём нет
// hint — замечание модели к прошлому ответу, forgiven — что принято на последней попытке; в лог идут только detail и названия
export type PartCheck<T> = { ok: true; value: T; forgiven?: string[] } | { ok: false; reason: PartFailure; detail?: string; hint?: string };

const MAX_DETAIL_ISSUES = 5;

export function schemaFailure(error: z.ZodError): { ok: false; reason: "schema"; detail: string; hint: string } {
  const detail = error.issues
    .slice(0, MAX_DETAIL_ISSUES)
    .map((issue) => {
      const limit = "maximum" in issue ? `<=${String(issue.maximum)}` : "minimum" in issue ? `>=${String(issue.minimum)}` : "";
      const keys = issue.code === "unrecognized_keys" ? `(${issue.keys.join(",")})` : "";
      return `${issue.path.join(".") || "root"}:${issue.code}${limit}${keys}`;
    })
    .join("; ");
  return { ok: false, reason: "schema", detail, hint: `Не прошли проверку поля: ${detail}. Исправь их по схеме.` };
}

export const hasStopWords = (value: unknown) => sectionStrings(value).some((text) => findStopWords(text).length > 0);

const STYLE_HINTS: Record<Exclude<StyleProblem, "gendered">, string> = {
  hedges: "Слишком много оговорок («может», «возможно»): оставь не больше одной на карточку.",
  empty_phrase: "Убери пустые фразы вроде «в твоей конкретной ситуации».",
  past_claim: "Нельзя утверждать о прошлом читателя («ты уже», «ты всегда»): пиши примерами.",
};

export type StyleReview = { fail: StyleProblem[]; forgiven: StyleProblem[]; hint: string };

// На последней попытке принимается больше оговорок и форма рода: такой текст лучше запасного, а в лог попадает пометка
export function reviewStyle(strings: readonly string[], maxHedges: number, maxHedgesFinal: number, final: boolean): StyleReview {
  const strict = styleProblems(strings, maxHedges);
  const fail = final ? styleProblems(strings, maxHedgesFinal).filter((problem) => problem !== "gendered") : strict;
  const forgiven = final ? strict.filter((problem) => !fail.includes(problem)) : [];
  const hints = fail.map((problem) => {
    if (problem !== "gendered") return STYLE_HINTS[problem];
    const forms = genderedForms(strings).map((form) => `«${form}»`).join(", ");
    return `Есть формы, зависящие от рода: ${forms}. Перепиши эти места в настоящем времени или безлично, текст подходит любому читателю.`;
  });
  return { fail, forgiven, hint: hints.join(" ") };
}

export function mergeReviews(reviews: readonly StyleReview[]): StyleReview {
  return {
    fail: [...new Set(reviews.flatMap((review) => review.fail))],
    forgiven: [...new Set(reviews.flatMap((review) => review.forgiven))],
    hint: [...new Set(reviews.map((review) => review.hint).filter(Boolean))].join(" "),
  };
}

export const styleFailure = (review: StyleReview): { ok: false; reason: "style"; detail: string; hint: string } => ({ ok: false, reason: "style", detail: review.fail.join(","), hint: review.hint });
const REPEAT_HINT = "Совет повторяет готовый текст или другую карточку: напиши своё действие для этой ситуации.";

export function validateOverview(raw: string, final = false, guard: RepeatGuard = { blocks: [] }): PartCheck<OverviewPart> {
  const json = extractJson(raw);
  if (json === undefined) return { ok: false, reason: "not_json" };
  const parsed = OverviewSchema.safeParse(json);
  if (!parsed.success) return schemaFailure(parsed.error);
  if (hasStopWords(parsed.data)) return { ok: false, reason: "stop_words" };
  if (guard.claimFacts) {
    const { headline, summary, others_see, traps } = parsed.data;
    const issues = reviewClaims([
      { path: "headline", text: headline }, { path: "summary", text: summary }, { path: "others_see", text: others_see },
      ...traps.map((trap, i) => ({ path: `traps.${i}.trap`, text: trap.trap })),
    ], guard.claimFacts);
    if (issues.length) return { ok: false, reason: "claims", ...claimFeedback(issues) };
  }
  const review = reviewStyle(sectionStrings(parsed.data), MAX_HEDGES_OVERVIEW, MAX_HEDGES_OVERVIEW_FINAL, final);
  if (review.fail.length > 0) return styleFailure(review);
  // «Вместо этого» из ловушек не должно быть готовым советом библиотеки или дословным советом карточки
  const repeated = parsed.data.traps.some((trap) => repeatsAny(trap.instead, [...guard.blocks, ...(guard.avoid ?? [])]));
  if (repeated && !final) return { ok: false, reason: "repeat", hint: REPEAT_HINT };
  const forgiven = [...review.forgiven, ...(repeated ? ["repeat"] : [])];
  return { ok: true, value: parsed.data, ...(forgiven.length > 0 ? { forgiven } : {}) };
}

// blocks — тексты библиотеки, avoid — советы соседней группы; на последней попытке повторы прощаются: лучше повтор, чем запасной текст
export type RepeatGuard = { blocks: readonly string[]; avoid?: readonly string[]; checkTraitReferences?: boolean; claimFacts?: readonly TraitFact[] };

// A narrow consistency check, not a semantic classifier. Only explicit scale names
// in the explanation are compared with the displayed trait tags.
const NAMED_TRAITS = [
  ["openness", /открытост[ьиью]\s+(?:опыту|к новому|новому)/iu],
  ["conscientiousness", /добросовестност[ьиью]/iu],
  ["extraversion", /экстраверси[яиюей]/iu],
  ["agreeableness", /доброжелательност[ьиью]/iu],
  ["stability", /эмоциональн[а-яё]+\s+устойчивост[ьиью]/iu],
] as const;

export function validateSituations(raw: string, expectedSeeds: readonly string[], guard: RepeatGuard = { blocks: [] }, final = false): PartCheck<SituationsPart> {
  const json = extractJson(raw);
  if (json === undefined) return { ok: false, reason: "not_json" };
  const parsed = SituationsSchema.safeParse(json);
  if (!parsed.success) return schemaFailure(parsed.error);
  if (hasStopWords(parsed.data)) return { ok: false, reason: "stop_words" };
  const review = mergeReviews(parsed.data.situations.map((card) => reviewStyle(sectionStrings(card), MAX_HEDGES_PER_CARD, MAX_HEDGES_PER_CARD_FINAL, final)));
  if (review.fail.length > 0) return styleFailure(review);
  const seeds = parsed.data.situations.map((card) => card.seed);
  if (seeds.length !== expectedSeeds.length || seeds.some((seed, index) => seed !== expectedSeeds[index])) return { ok: false, reason: "seeds" };
  if (guard.checkTraitReferences && parsed.data.situations.some((card) => NAMED_TRAITS.some(([trait, pattern]) => pattern.test(card.why) && !card.traits.includes(trait)))) {
    return { ok: false, reason: "traits", hint: "В why названа черта, отсутствующая в traits. Перепиши объяснение, опираясь на одну-две указанные черты; не приписывай им свойства другой шкалы." };
  }
  if (guard.claimFacts) {
    const issues = reviewClaims(parsed.data.situations.flatMap((card, i) => [
      { path: `situations.${i}.title`, text: card.title },
      { path: `situations.${i}.scene`, text: card.scene },
      { path: `situations.${i}.why`, text: card.why },
    ]), guard.claimFacts);
    if (issues.length) return { ok: false, reason: "claims", ...claimFeedback(issues) };
  }
  const repeated = hasRepeatedAction(parsed.data, guard);
  if (repeated && !final) return { ok: false, reason: "repeat", hint: REPEAT_HINT };
  const forgiven = [...review.forgiven, ...(repeated ? ["repeat"] : [])];
  return { ok: true, value: parsed.data, ...(forgiven.length > 0 ? { forgiven } : {}) };
}

function hasRepeatedAction(part: SituationsPart, guard: RepeatGuard): boolean {
  const actions = part.situations.map((card) => card.do);
  return actions.some((action, index) => repeatsAny(action, [...guard.blocks, ...(guard.avoid ?? []), ...actions.filter((_, other) => other !== index)]));
}

export function assembleChapterCards(overview: OverviewPart, a: SituationsPart, b: SituationsPart): ChapterCardsSections | null {
  const situations = [...a.situations, ...b.situations];
  // Одинаковые названия значат, что модель повторила карточку, — такую главу не сохраняем
  if (new Set(situations.map((card) => card.title)).size !== situations.length) return null;
  return parseChapterCards({ version: 2, ...overview, situations });
}
