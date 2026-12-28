import { createGigaChatWriter, createYandexWriter, createYandexCompatibleWriter, QA_CHALLENGER, type ReportWriter } from "@grani/ai";
import { CHAPTER_KINDS } from "@grani/core";
import type { AiConfig } from "./env";

// Без провайдера разборы собираются из блоков — так работает локальная разработка
export function createWriter(config: AiConfig, fetchFn: typeof fetch): ReportWriter | null {
  if (config.provider === "yandex") return createYandexWriter({ apiKey: config.apiKey, folderId: config.folderId, fetchFn });
  if (config.provider === "gigachat") return createGigaChatWriter({ authKey: config.authKey, scope: config.scope, fetchFn });
  return null;
}

// DeepSeek is the reviewed paid writer; the configured provider remains the reserve.
export function createPaidWriter(config: AiConfig, fetchFn: typeof fetch): ReportWriter | null {
  return config.provider === "yandex" && config.paidModel === "deepseek"
    ? createYandexCompatibleWriter({apiKey:config.apiKey,folderId:config.folderId,model:QA_CHALLENGER,fetchFn}) : null;
}

// Keep this allowlist shared by the worker and synthetic QA.
export function usesPaidWriter(kind: string): boolean {
  return kind === "full" || kind === "portrait" || kind === "life" || kind === "pair" || kind === "friends" || (CHAPTER_KINDS as readonly string[]).includes(kind);
}
