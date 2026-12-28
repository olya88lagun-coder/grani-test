import {
  assembleChapterCards,
  blockTexts,
  buildChapterPartPrompt,
  CHAPTER_PARTS,
  partSeeds,
  validateOverview,
  validateSituations,
  type ChapterCardsContext,
  type ChapterPart,
  type PartCheck,
} from "./chapter-cards";
import type { Prompt } from "./prompt";
import { completeWithTimeout, GENERATION_ATTEMPTS, GENERATION_TIMEOUT_MS, TimeoutError, type GenerateLog, type ReportWriter } from "./generate";
import { repeatsAny } from "./chapter-overlap";
import type { ChapterCardsSections } from "./sections";
import { personalFacts } from "./input";

export type Options = { timeoutMs?: number; attempts?: number; log?: GenerateLog };
export type PartResult<T> = { value: T; attempts: number };

// Замечание к прошлому ответу идёт отдельным полем входа: модель исправляет конкретные места, а не пишет всё заново вслепую
function withFix(prompt: Prompt, hint: string | undefined): Prompt {
  return hint ? { ...prompt, user: JSON.stringify({ ...(JSON.parse(prompt.user) as object), fix: hint }) } : prompt;
}

export async function runPrompt<T>(writer: ReportWriter, label: { kind: string; part: string }, prompt: Prompt, check: (raw: string, final: boolean) => PartCheck<T>, options: Options): Promise<PartResult<T> | null> {
  const attempts = options.attempts ?? GENERATION_ATTEMPTS;
  let hint: string | undefined;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let reason: string;
    let detail: string | undefined;
    try {
      const checked = check(await completeWithTimeout(writer, withFix(prompt, hint), options.timeoutMs ?? GENERATION_TIMEOUT_MS), attempt === attempts);
      if (checked.ok) {
        if (checked.forgiven) options.log?.("chapter part accepted with remarks", { kind: label.kind, writer: writer.name, part: label.part, attempt, forgiven: checked.forgiven });
        return { value: checked.value, attempts: attempt };
      }
      reason = checked.reason;
      detail = checked.detail;
      hint = checked.hint;
    } catch (error) {
      reason = error instanceof TimeoutError ? "timeout" : `error: ${String(error)}`;
    }
    // Текст ответа в лог не пишется: в нём может оказаться то, что проверка как раз не пропустила
    options.log?.("chapter part rejected", { kind: label.kind, writer: writer.name, part: label.part, attempt, reason, ...(detail ? { detail } : {}) });
  }
  return null;
}

export function runPart<T>(writer: ReportWriter, part: ChapterPart, ctx: ChapterCardsContext, check: (raw: string, final: boolean) => PartCheck<T>, options: Options): Promise<PartResult<T> | null> {
  return runPrompt(writer, { kind: ctx.kind, part }, buildChapterPartPrompt(part, ctx), check, options);
}

// Три части идут параллельно: так глава укладывается во время одной задачи, а сбой одной части не портит остальные.
// Если какая-то часть не получилась за все попытки, возвращается null — вызывающий соберёт главу из блоков
// Строгие проверки (стиль, повторы, род) отклоняют ответы чаще, чем общая генерация, поэтому у карточек пять попыток вместо трёх
export const CARD_ATTEMPTS = 5;

export async function generateChapterCards(writer: ReportWriter, rawCtx: ChapterCardsContext, rawOptions: Options = {}): Promise<{ sections: ChapterCardsSections; attempts: number } | null> {
  const ctx = rawCtx;
  const options: Options = { attempts: CARD_ATTEMPTS, ...rawOptions };
  const [overviewPart, partA, partB] = CHAPTER_PARTS;
  const idsOf = (part: ChapterPart) => partSeeds(ctx.kind, part).map((seed) => seed.id);
  const blocks = blockTexts(ctx);
  const guard = { blocks, claimFacts: personalFacts(ctx.result).traits, checkTraitReferences: true };
  const [firstOverview, a, firstB] = await Promise.all([
    runPart(writer, overviewPart!, ctx, (raw, final) => validateOverview(raw, final, guard), options),
    runPart(writer, partA!, ctx, (raw, final) => validateSituations(raw, idsOf(partA!), guard, final), options),
    runPart(writer, partB!, ctx, (raw, final) => validateSituations(raw, idsOf(partB!), guard, final), options),
  ]);
  if (!firstOverview || !a || !firstB) return null;

  // Группы пишутся порознь и могут дать одинаковый совет: вторую просим ещё раз, зная советы первой
  let b = firstB;
  const actionsA = a.value.situations.map((card) => card.do);
  if (b.value.situations.some((card) => repeatsAny(card.do, actionsA))) {
    options.log?.("chapter part repeats another", { kind: ctx.kind, writer: writer.name, part: partB });
    const again = await runPart(writer, partB!, ctx, (raw, final) => validateSituations(raw, idsOf(partB!), { ...guard, avoid: actionsA }, final), options);
    if (again) b = { value: again.value, attempts: Math.max(b.attempts, again.attempts) };
  }

  // Обзор пишется независимо от карточек: его «вместо этого» могло совпасть с их советами — просим ещё раз с запретом на них
  let overview = firstOverview;
  const actions = [...a.value.situations, ...b.value.situations].map((card) => card.do);
  if (overview.value.traps.some((trap) => repeatsAny(trap.instead, actions))) {
    options.log?.("chapter part repeats another", { kind: ctx.kind, writer: writer.name, part: overviewPart });
    const again = await runPart(writer, overviewPart!, ctx, (raw, final) => validateOverview(raw, final, { ...guard, avoid: actions }), options);
    if (again) overview = { value: again.value, attempts: Math.max(overview.attempts, again.attempts) };
  }

  const sections = assembleChapterCards(overview.value, a.value, b.value);
  if (!sections) {
    options.log?.("chapter cards rejected", { kind: ctx.kind, writer: writer.name, reason: "assembly" });
    return null;
  }
  return { sections, attempts: Math.max(overview.attempts, a.attempts, b.attempts) };
}
