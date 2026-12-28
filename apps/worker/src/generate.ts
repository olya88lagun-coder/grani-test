import {
  buildFriendsInput,
  buildPairInput,
  buildPersonalInput,
  generateChapterCards,
  generateLifeCards,
  generatePortrait,
  generateReport,
  type GenerateLog,
  type GeneratedReport,
  type PersonalScores,
  type ReportInput,
  type ReportWriter,
} from "@grani/ai";
import { compareFriendAnswers, hasCardsFormat, type Library } from "@grani/content";
import { CHAPTER_KINDS, friendsReportDue, isExtraKind, unlockedKinds, type ChapterKind, type ExtraKind, type GenerateJob, type NotifyJob } from "@grani/core";
import {
  getActivePair,
  getInviteForResult,
  getReport,
  getResult,
  listFriendAnswers,
  listOwnedProducts,
  listReports,
  saveReport,
  type Database,
  type ReportTarget,
} from "@grani/db";
import type { Logger } from "./log";
import { usesPaidWriter } from "./ai";

export type GenerateDeps = {
  db: Database;
  library: Library;
  writer: ReportWriter | null;
  paidWriter?: ReportWriter | null;
  log: Logger;
  enqueueNotify: (job: NotifyJob) => Promise<void>;
  // Пилот: главы с темами пишутся карточками; по умолчанию выключено
  chapterCardsV2?: boolean;
  // Карточки «В жизни»; по умолчанию выключено
  lifeCardsV1?: boolean;
  // Блоки «Портрета»; по умолчанию выключено
  portraitV1?: boolean;
};

const targetOf = (job: GenerateJob): ReportTarget => (job.kind === "pair" ? { pairId: job.pairId } : { resultId: job.resultId });

async function buildInput(job: GenerateJob, deps: GenerateDeps): Promise<ReportInput | null> {
  if (job.kind === "pair") {
    const pair = await getActivePair(deps.db, job.pairId);
    return pair ? buildPairInput(deps.library, pair.members[0].result.scores, pair.members[1].result.scores) : null;
  }
  // Дополнительные отчёты идут отдельным путём без общего входа и без запасного текста (см. runLife)
  if (isExtraKind(job.kind)) return null;
  const result = await getResult(deps.db, job.resultId);
  if (!result) return null;
  if (job.kind !== "friends") return buildPersonalInput(deps.library, job.kind, result);

  // Сайт проверил условия при постановке задачи; проверяем ещё раз — между ними могло пройти время
  const invite = await getInviteForResult(deps.db, result.id);
  const friendAnswers = invite ? await listFriendAnswers(deps.db, invite.id) : [];
  if (!friendsReportDue(await listOwnedProducts(deps.db, { resultId: result.id }), friendAnswers.length)) return null;
  const comparison = compareFriendAnswers(result.answers, friendAnswers);
  return comparison ? buildFriendsInput(result, comparison) : null;
}

const isChapter = (kind: GenerateJob["kind"]) => (CHAPTER_KINDS as readonly string[]).includes(kind);

// Главы из набора «все четыре» объявляются одним сообщением: его ставит та задача, после которой готовы все четыре.
// Id уведомления выводится из результата, поэтому даже две одновременные «последние» главы дадут одно сообщение
async function announcementFor(job: GenerateJob, reportId: string, deps: GenerateDeps): Promise<NotifyJob | null> {
  if (job.kind === "pair" || !isChapter(job.kind)) return { kind: "report_ready", reportId };
  const target = { resultId: job.resultId };
  const owned = await listOwnedProducts(deps.db, target);
  if (!owned.includes("chapters_all")) return { kind: "report_ready", reportId };
  const ready = new Set((await listReports(deps.db, target)).map((report) => report.kind));
  return CHAPTER_KINDS.every((kind) => ready.has(kind)) ? { kind: "chapters_ready", resultId: job.resultId } : null;
}

type ChapterJob = { kind: ChapterKind; resultId: string };

// Формат карточек — только у глав с темами и только при включённом флаге и подключённом ИИ
function usesCards(job: GenerateJob, deps: GenerateDeps): job is ChapterJob {
  return deps.chapterCardsV2 === true && deps.writer !== null && isChapter(job.kind) && hasCardsFormat(job.kind as ChapterKind);
}

async function generateCards(job: ChapterJob, deps: GenerateDeps, log: GenerateLog): Promise<{value: GeneratedReport | null; model: string} | null> {
  const result = await getResult(deps.db, job.resultId);
  if (!result) return null;
  // Keep the same per-part attempt budget as live product QA. A failed chapter is
  // discarded in full before the reserve writer starts, so its parts never mix.
  return paidWithReserve(deps.paidWriter, deps.writer, async (writer): Promise<GeneratedReport | null> => {
    const cards = await generateChapterCards(writer, { library: deps.library, kind: job.kind, result }, { log });
    return cards ? { sections: cards.sections, source: "ai", attempts: cards.attempts } : null;
  }, value => value !== null, log);
}

type ExtraJob = { kind: ExtraKind; resultId: string };
const isExtra = (job: GenerateJob): job is ExtraJob => isExtraKind(job.kind);

type ExtraContext = { library: Library; result: PersonalScores };
type ExtraRun = { sections: unknown; attempts: number } | null;
type Extra = { enabled: (deps: GenerateDeps) => boolean; failure: string; generate: (writer: ReportWriter, ctx: ExtraContext, log: GenerateLog, attempts?: number) => Promise<ExtraRun> };

// Дополнительные отчёты не имеют запасного текста: запасной вариант — прежний вид вкладки.
// Поэтому без ИИ, без флага, без оплаченного разбора или после исчерпанных попыток отчёт просто не сохраняется
const EXTRAS: Readonly<Record<ExtraKind, Extra>> = {
  life: { enabled: (deps) => deps.lifeCardsV1 === true, failure: "life cards failed", generate: (writer, ctx, log, attempts) => generateLifeCards(writer, ctx, { log, ...(attempts !== undefined ? {attempts} : {}) }) },
  portrait: { enabled: (deps) => deps.portraitV1 === true, failure: "portrait failed", generate: (writer, ctx, log, attempts) => generatePortrait(writer, ctx, { log, ...(attempts !== undefined ? {attempts} : {}) }) },
};

// Switch only after the whole section fails validation; never mix providers within a section.
export async function paidWithReserve<T>(primary: ReportWriter | null | undefined, reserve: ReportWriter | null,
  run: (writer: ReportWriter, attempts?: number) => Promise<T>, accepted: (value:T) => boolean, log: GenerateLog): Promise<{value:T; model:string} | null> {
  if(primary){
    const value=await run(primary,2);
    if(accepted(value)) return {value,model:primary.name};
    log("paid AI reserve requested",{primary:primary.name,reserve:reserve?.name ?? "none"});
  }
  return reserve ? {value:await run(reserve),model:reserve.name} : null;
}

async function runExtra(job: ExtraJob, deps: GenerateDeps): Promise<void> {
  const extra = EXTRAS[job.kind];
  if (!extra.enabled(deps) || deps.writer === null) {
    deps.log("info", "report skipped", { kind: job.kind });
    return;
  }
  const target = { resultId: job.resultId };
  const result = await getResult(deps.db, job.resultId);
  // Сайт проверил доступ при постановке задачи; проверяем ещё раз — между ними могло пройти время
  if (!result || !unlockedKinds(await listOwnedProducts(deps.db, target)).has(job.kind)) {
    deps.log("info", "report skipped", { kind: job.kind });
    return;
  }
  const log:GenerateLog=(message,fields)=>deps.log("warn",message,{kind:job.kind,...fields});
  const selected=await paidWithReserve(deps.paidWriter,deps.writer,(writer,attempts)=>extra.generate(writer,{library:deps.library,result},log,attempts),value=>value!==null,log);
  const generated=selected?.value;
  if (!generated) {
    deps.log("warn", extra.failure, { kind: job.kind });
    return;
  }
  const { created } = await saveReport(deps.db, { target, kind: job.kind, sections: generated.sections, source: "ai" });
  deps.log("info", "report generated", { kind: job.kind, source: "ai", model: selected?.model, attempts: generated.attempts, created });
}

export async function runGenerate(job: GenerateJob, deps: GenerateDeps): Promise<void> {
  const target = targetOf(job);
  if (await getReport(deps.db, target, job.kind)) return;
  if (isExtra(job)) return runExtra(job, deps);
  const input = await buildInput(job, deps);
  if (!input) {
    deps.log("info", "report skipped", { kind: job.kind });
    return;
  }
  const log:GenerateLog=(message,fields)=>deps.log("warn",message,{kind:job.kind,...fields});
  const cardsRequested = usesCards(job, deps);
  const selected = cardsRequested
    ? await generateCards(job, deps, log)
    : usesPaidWriter(job.kind) && deps.paidWriter
      ? await paidWithReserve(deps.paidWriter,deps.writer,(writer,attempts)=>generateReport(writer,input,{log,...(attempts!==undefined?{attempts}:{})}),value=>value.source==="ai",log)
      : null;
  // If both card writers fail, use the existing library fallback, never a third AI request.
  const generated = selected?.value ?? (await generateReport(cardsRequested ? null : deps.writer, input, { log }));
  const { report, created } = await saveReport(deps.db, { target, kind: job.kind, sections: generated.sections, source: generated.source });
  deps.log("info", "report generated", { kind: job.kind, source: generated.source, model: generated.source==="ai"?(selected?.model ?? deps.writer?.name):undefined, attempts: generated.attempts, created });
  if (!created) return;
  const announcement = await announcementFor(job, report.id, deps);
  if (announcement) await deps.enqueueNotify(announcement);
}
