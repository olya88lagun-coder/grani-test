import { buildPersonalInput, generateReport, generatePortrait, generateLifeCards, type GenerateLog, type ReportWriter } from "@grani/ai";
import { getLibrary } from "@grani/content/data";
import { stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { createWriter } from "./ai";
import { readWorkerEnv } from "./env";

// This command is independent of the queue and DB. Never use real users or scores here.
const profiles: ReadonlyArray<{ name: string; scores: TraitScores }> = [
  { name: "mixed", scores: { openness: 85, conscientiousness: 90, extraversion: 25, agreeableness: 35, stability: 65 } },
  { name: "borderline", scores: { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, stability: 50 } },
];
const emit = (value: unknown) => console.log(JSON.stringify(value));
async function main() {
  const offline = process.argv.includes("--offline");
  const env = offline ? null : readWorkerEnv();
  const library = getLibrary();
  const models = new Set<string>();
  // Record only the requested public model name, never headers, credentials, or folder IDs.
  const observedFetch: typeof fetch = (input, init) => {
    if (typeof init?.body === "string") {
      try {
        const body = JSON.parse(init.body) as { model?: string; modelUri?: string };
        if (body.model === "GigaChat") models.add(body.model);
        if (body.modelUri?.endsWith("/yandexgpt/latest")) models.add("yandexgpt/latest");
      } catch { /* OAuth form body is not JSON. */ }
    }
    return fetch(input, init);
  };
  const writer = env ? createWriter(env.ai, observedFetch) : null;
  let requests = 0;
  const measured: ReportWriter | null = writer ? {
    name: writer.name,
    complete(prompt, signal) {
      requests += 1;
      return writer.complete(prompt, signal);
    },
  } : null;
  emit({ event: "configuration", strategy: "profile-evidence-v1-life-editorial", offline, provider: env?.ai.provider ?? "none", portraitV1: env?.portraitV1 ?? false, lifeCardsV1: env?.lifeCardsV1 ?? false });
  let failed = !offline && !writer;
  for (const profile of profiles) {
    const result = { scores: profile.scores, typeCode: typeCodeOf(profile.scores), stability: stabilityOf(profile.scores) };
    const ctx = { library, result };
    const log: GenerateLog = (message, extra) => {
      // The production generator's raw model answers and errors must not be included in logs.
      const reason = typeof extra.reason === "string" ? extra.reason : "";
      const safeReason = reason.startsWith("error:") ? (reason.match(/responded (\d{3})/)?.[0] ?? "provider_error") : /^[a-z0-9_ -]{1,80}$/i.test(reason) ? reason : undefined;
      const safeStyleCodes = new Set(["hedges", "empty_phrase", "past_claim", "gendered", "repeat"]);
      const detail = typeof extra.detail === "string" ? extra.detail.split(",").filter((code) => safeStyleCodes.has(code)) : [];
      const forgiven = Array.isArray(extra.forgiven) ? extra.forgiven.filter((code: unknown) => typeof code === "string" && safeStyleCodes.has(code)) : [];
      emit({ event: "diagnostic", profile: profile.name, message, kind: extra.kind, part: extra.part, attempt: extra.attempt, reason: safeReason, ...(detail.length ? { detail } : {}), ...(forgiven.length ? { forgiven } : {}) });
    };
    let start = Date.now(), before = requests;
    const full = await generateReport(measured, buildPersonalInput(library, "full", result), { log });
    emit({ event: "report", profile: profile.name, scores: profile.scores, kind: "full", source: full.source, attempts: full.attempts, calls: requests - before, elapsedMs: Date.now() - start, sections: full.sections });
    if (!offline && full.source !== "ai") failed = true;
    for (const kind of ["portrait", "life"] as const) {
      const enabled = kind === "portrait" ? env?.portraitV1 : env?.lifeCardsV1;
      if (!enabled || !measured) {
        emit({ event: "report", profile: profile.name, kind, source: enabled ? "unavailable" : "disabled" });
        if (enabled && !measured) failed = true;
        continue;
      }
      start = Date.now();
      before = requests;
      const generated = kind === "portrait" ? await generatePortrait(measured, ctx, { log }) : await generateLifeCards(measured, ctx, { log });
      emit({ event: "report", profile: profile.name, scores: profile.scores, kind, source: generated ? "ai" : "unavailable", attempts: generated?.attempts, calls: requests - before, elapsedMs: Date.now() - start, sections: generated?.sections });
      if (!generated) failed = true;
    }
  }
  emit({ event: "summary", offline, provider: writer?.name ?? "none", models: [...models], calls: requests, success: !failed });
  if (failed) process.exitCode = 1;
}
main().catch(() => {
  emit({ event: "fatal", reason: "configuration_or_generation_error" });
  process.exitCode = 1;
});
