import type { GenerateLog, ReportWriter } from "./generate";
import { CARD_ATTEMPTS, runPrompt } from "./generate-chapter";
import type { PortraitContext } from "./portrait-cards";
import { buildEditorialPortraitPrompt, validateEditorialPortrait } from "./portrait-editorial";
import type { PortraitSections } from "./sections";

type Options = { timeoutMs?: number; attempts?: number; log?: GenerateLog };

// Фраза и пять блоков «Портрета» одним запросом. Если за все попытки не получилось, возвращается null:
// запасного текста у вкладки нет, на странице остаётся нынешний вид
export async function generatePortrait(writer: ReportWriter, ctx: PortraitContext, rawOptions: Options = {}): Promise<{ sections: PortraitSections; attempts: number } | null> {
  const options: Options = { attempts: CARD_ATTEMPTS, ...rawOptions };
  const result = await runPrompt(writer, { kind: "portrait", part: "portrait" }, buildEditorialPortraitPrompt(ctx.result), (raw) => validateEditorialPortrait(raw, ctx.result), options);
  return result ? { sections: result.value, attempts: result.attempts } : null;
}
