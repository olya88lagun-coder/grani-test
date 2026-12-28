import { createGigaChatWriter, createYandexWriter, createYandexCompatibleWriter, QA_CHALLENGER, type ReportWriter } from "@grani/ai";
import type { AiConfig } from "./env";

// Без провайдера разборы собираются из блоков — так работает локальная разработка
export function createWriter(config: AiConfig, fetchFn: typeof fetch): ReportWriter | null {
  if (config.provider === "yandex") return createYandexWriter({ apiKey: config.apiKey, folderId: config.folderId, fetchFn });
  if (config.provider === "gigachat") return createGigaChatWriter({ authKey: config.authKey, scope: config.scope, fetchFn });
  return null;
}

// DeepSeek is the reviewed default for the purchased personal atlas only, never friends/pair/chapters.
export function createPaidWriter(config: AiConfig, fetchFn: typeof fetch): ReportWriter | null {
  return config.provider === "yandex" && config.paidModel === "deepseek"
    ? createYandexCompatibleWriter({apiKey:config.apiKey,folderId:config.folderId,model:QA_CHALLENGER,fetchFn}) : null;
}
