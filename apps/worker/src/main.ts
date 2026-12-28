import { getLibrary } from "@grani/content/data";
import { NOTIFY_JOB_OPTIONS, notifyJobKey, QUEUES, RETENTION_CRON, type GenerateJob, type NotifyJob } from "@grani/core";
import { createDb, jobIdFor } from "@grani/db";
import { PgBoss } from "pg-boss";
import { createWriter, createPaidWriter } from "./ai";
import { readWorkerEnv } from "./env";
import { runGenerate } from "./generate";
import { log } from "./log";
import { runNotify } from "./notify";
import { runRetention } from "./retention";
import { dryRunSender, type Senders } from "./senders";
import { createVkSender } from "./vk";

const SHUTDOWN_TIMEOUT_MS = 20_000;

const env = readWorkerEnv();
const db = createDb(env.DATABASE_URL, { maxConnections: env.poolMax });

function buildSenders(): Senders {
  if (env.dryRun) return { vk: dryRunSender("vk", log) };
  return env.vkGroupToken ? { vk: createVkSender({ token: env.vkGroupToken, fetchFn: fetch }) } : {};
}

const senders = buildSenders();
const boss = new PgBoss({ connectionString: env.DATABASE_URL, max: env.poolMax });
boss.on("error", (error) => log("error", "pg-boss error", { error: String(error) }));
await boss.start();
await boss.createQueue(QUEUES.notify);
await boss.createQueue(QUEUES.generate);
await boss.createQueue(QUEUES.retention);

const writer = createWriter(env.ai, fetch);
const paidWriter = createPaidWriter(env.ai, fetch);
const library = getLibrary();
const enqueueNotify = async (job: NotifyJob) => {
  await boss.send(QUEUES.notify, job, { ...NOTIFY_JOB_OPTIONS, id: jobIdFor(notifyJobKey(job)) });
};

await boss.work<GenerateJob>(QUEUES.generate, async ([job]) => {
  if (!job) return;
  try {
    await runGenerate(job.data, { db, library, writer, paidWriter, log, enqueueNotify, chapterCardsV2: env.chapterCardsV2, lifeCardsV1: env.lifeCardsV1, portraitV1: env.portraitV1 });
  } catch (error) {
    log("warn", "generate job failed", { kind: job.data.kind, error: String(error), cause: error instanceof Error ? String(error.cause) : undefined });
    throw error;
  }
});

await boss.work<NotifyJob>(QUEUES.notify, async ([job]) => {
  if (!job) return;
  try {
    await runNotify(job.data, { db, senders, appUrl: env.APP_URL, log });
  } catch (error) {
    // pg-boss пометит задачу для повтора, но в лог контейнера без этого ничего не попадёт
    // У ошибок Drizzle в тексте только запрос, а причина (ECONNRESET, нарушение ограничения) лежит в cause
    log("warn", "notify job failed", { kind: job.data.kind, error: String(error), cause: error instanceof Error ? String(error.cause) : undefined });
    throw error;
  }
});

// Расписание хранится в базе pg-boss и переживает перезапуск; повторная регистрация с тем же именем обновляет его
await boss.schedule(QUEUES.retention, RETENTION_CRON);
await boss.work(QUEUES.retention, async () => {
  try {
    await runRetention({ db, log });
  } catch (error) {
    log("warn", "retention job failed", { error: String(error), cause: error instanceof Error ? String(error.cause) : undefined });
    throw error;
  }
});

log("info", "worker started", { vk: senders.vk !== undefined, dryRun: env.dryRun, ai: env.ai.provider, paidAi: paidWriter?.name ?? writer?.name ?? "none", pairAi: paidWriter?.name ?? writer?.name ?? "none", friendsAi: paidWriter?.name ?? writer?.name ?? "none", chapterAi: paidWriter?.name ?? writer?.name ?? "none", chapterCardsV2: env.chapterCardsV2, lifeCardsV1: env.lifeCardsV1, portraitV1: env.portraitV1 });

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log("info", "worker stopping", { signal });
  await boss.stop({ graceful: true, timeout: SHUTDOWN_TIMEOUT_MS });
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
