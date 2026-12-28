// Test commands only. Never import this module from the customer worker.
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ledger = "/var/lib/ai-qa";
const deep = "deepseek-v4.1-flash";
const giga = "GigaChat-2-Max";

function reserve(day: string, metadata: object, directory: string) {
  // Claim one entire 10 RUB allowance. Crashes and timeouts never refund it.
  for (let slot = 1; slot <= 3; slot++) {
    const file = join(directory, day + "-" + slot + ".jsonl");
    try {
      writeFileSync(file, JSON.stringify({ ...metadata, reservedRub: 10 }) + "\n",
        { flag: "wx", mode: 0o600 });
      return file;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  throw Error("Daily QA allowance exhausted (30 RUB)");
}

export function manualQA(site: string, product: string, model: string,
  transport: typeof fetch = fetch, directory = ledger): typeof fetch {
  const env = process.env;
  if (env.CI || env.GITHUB_ACTIONS || env.QA_CONFIRM !== "10-RUB") {
    throw Error("Paid QA disabled. Manual only, QA_CONFIRM=10-RUB required");
  }
  const isDeep = model === deep;
  if (!isDeep && model !== giga) throw Error("Unknown QA model");
  const inputRate = isDeep ? 0.30 : Number(env.QA_GIGA_RUB_PER_1K);
  const outputRate = isDeep ? 0.50 : inputRate;
  if (!Number.isFinite(inputRate) || inputRate <= 0) throw Error("Set GigaChat upper rate per 1000 tokens");
  const day = new Date().toISOString().slice(0, 10);
  const file = reserve(day, { site, product, model, at: new Date().toISOString(), inputRate, outputRate }, directory);
  let remaining = 1000, calls = 0;
  return async (url, init) => {
    if (day !== new Date().toISOString().slice(0, 10)) throw Error("QA day changed");
    const options = { ...init, redirect: "error" as const };
    if (!isDeep && url === "https://ngw.devices.sberbank.ru:9443/api/v2/oauth") return transport(url, options);
    if (url !== (isDeep ? "https://ai.api.cloud.yandex.net/v1/chat/completions" : "https://api.giga.chat/v1/chat/completions")
      || typeof init?.body !== "string") throw Error("Unexpected QA endpoint");
    const body = JSON.parse(init.body);
    if ((isDeep ? !/^gpt:\/\/[a-z0-9-]+\/deepseek-v4\.1-flash$/.test(body.model) : body.model !== giga)
      || !Number.isSafeInteger(body.max_tokens) || body.max_tokens < 1 || body.max_tokens > 5000
      || body.stream || (body.n ?? 1) !== 1) throw Error("Unexpected QA payload");
    // Conservative estimate: whole UTF-8 request plus framing, full output, no cache credit.
    const kopecks = Math.ceil(((Buffer.byteLength(init.body) + 512) * inputRate + body.max_tokens * outputRate) / 10);
    if (calls >= 2 || kopecks > remaining) throw Error("QA request exceeds run budget");
    remaining -= kopecks;
    calls++;
    const log = (data: object) => appendFileSync(file, JSON.stringify(data) + "\n");
    log({ call: calls, reservedKopecks: kopecks, remaining });
    const response = await transport(url, options).catch(error => { remaining = 0; throw error; });
    const data = await response.clone().json().catch(() => null) as { usage?: { prompt_tokens: number; completion_tokens: number } } | null;
    const usage = data?.usage;
    const input = usage?.prompt_tokens ?? -1, output = usage?.completion_tokens ?? -1;
    const known = Number.isSafeInteger(input) && Number.isSafeInteger(output) && input >= 0 && output >= 0;
    const estimatedRub = known ? (input * inputRate + output * outputRate) / 1000 : null;
    if (!response.ok || estimatedRub === null || estimatedRub * 100 > kopecks) remaining = 0;
    log({ status: response.status, estimatedRub, ...(known ? { input, output } : {}) });
    return response;
  };
}
