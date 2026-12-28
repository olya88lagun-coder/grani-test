import type { ReportKind } from "@grani/core";
import { validateFullAdvice } from "./full-advice";
import { fallbackSections } from "./fallback";
import type { ReportInput } from "./input";
import { buildPrompt, type Prompt } from "./prompt";
import type { ReportSections } from "./sections";
import { validateModelOutput } from "./validate";
import { claimFeedback, reviewClaims } from "./claim-review";

export type ReportWriter = { readonly name: string; complete(prompt: Prompt, signal: AbortSignal): Promise<string> };
export type GenerateLog = (message: string, extra: Record<string, unknown>) => void;
export type GeneratedReport = { sections: ReportSections[ReportKind]; source: "ai" | "fallback"; attempts: number };

export const GENERATION_TIMEOUT_MS = 60_000;
export const GENERATION_ATTEMPTS = 3;

export class TimeoutError extends Error {}

// Сигнал отменяет запрос у провайдера; гонка с таймером страхует, если провайдер сигнал не слушает
export async function completeWithTimeout(writer: ReportWriter, prompt: Prompt, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, timeoutMs);
  });
  try {
    return await Promise.race([writer.complete(prompt, controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateReport(
  writer: ReportWriter | null,
  input: ReportInput,
  options: { timeoutMs?: number; attempts?: number; log?: GenerateLog } = {},
): Promise<GeneratedReport> {
  if (!writer) return { sections: fallbackSections(input), source: "fallback", attempts: 0 };
  const attempts = options.attempts ?? GENERATION_ATTEMPTS;
  const prompt = buildPrompt(input);
  let correction = "";
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let reason: string;
    try {
      const raw = await completeWithTimeout(writer, correction ? { ...prompt, system: `${prompt.system}\n\n${correction}` } : prompt, options.timeoutMs ?? GENERATION_TIMEOUT_MS);
      const checked = input.kind === "full" ? validateFullAdvice(raw, input.facts) : validateModelOutput(input.kind, raw);
      if (checked.ok) {
        const issues = input.kind === "pair" || input.kind === "friends"
          ? reviewClaims(Object.entries(checked.sections).flatMap(([path, text]) => typeof text === "string" ? [{ path, text }] : []), [])
          : [];
        if (!issues.length) return { sections: checked.sections, source: "ai", attempts: attempt };
        reason = "claims";
        correction = claimFeedback(issues).hint;
      } else {
        reason = checked.reason;
        // Повторяем запрос с безопасной подсказкой, не передавая отклонённый текст модели.
        correction = {
          not_json: "Предыдущий ответ не удалось прочитать. Верни только один валидный JSON-объект без Markdown.",
          schema: "Предыдущий ответ не соответствует схеме. Проверь все обязательные ключи, количество элементов, длину полей и отсутствие лишних ключей.",
          style: "Предыдущие советы слишком общие, повторяются или содержат утверждения о человеке. Назови конкретный шаг, критерий или число, сохраняя порядок focus.",
          stop_words: "Предыдущий ответ нарушил ограничения содержания. Перепиши его без запрещённых тем, опираясь на черты и практические наблюдения.",
        }[checked.reason];
        if(input.kind==="full"&&"hint" in checked&&checked.hint) correction+=" "+checked.hint;
      }
    } catch (error) {
      reason = error instanceof TimeoutError ? "timeout" : `error: ${String(error)}`;
      if(input.kind==="full") correction=(correction?correction+" ":"")+"Верни короткий законченный JSON с четырьмя tips. Не добавляй пояснений или рассуждений; action 90–160 знаков.";
    }
    // Текст ответа в лог не пишется: в нём может оказаться то, что проверка как раз не пропустила
    options.log?.("report attempt rejected", { kind: input.kind, writer: writer.name, attempt, reason });
  }
  return { sections: fallbackSections(input), source: "fallback", attempts };
}
