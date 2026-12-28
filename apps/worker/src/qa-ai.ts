import { createYandexCompatibleWriter, QA_CHALLENGER, parseSections, buildPersonalInput, generateReport } from "@grani/ai";
import { getLibrary } from "@grani/content/data";
import { stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { productCases, runProducts } from "./qa-products";
import { manualQA } from "./qa-budget";

// This command is independent of the queue and DB. Never use real users or scores here.
const profiles: ReadonlyArray<{ name: string; scores: TraitScores }> = [
  { name: "mixed", scores: { openness: 85, conscientiousness: 90, extraversion: 25, agreeableness: 35, stability: 65 } },
  { name: "borderline", scores: { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, stability: 50 } },
  { name: "low", scores: { openness: 20, conscientiousness: 25, extraversion: 30, agreeableness: 20, stability: 25 } },
  { name: "high", scores: { openness: 85, conscientiousness: 90, extraversion: 80, agreeableness: 85, stability: 90 } },
  { name: "opposite", scores: { openness: 20, conscientiousness: 20, extraversion: 80, agreeableness: 80, stability: 30 } },
  { name: "boundary", scores: { openness: 45, conscientiousness: 55, extraversion: 57, agreeableness: 43, stability: 50 } },
];
const emit = (value: unknown) => console.log(JSON.stringify(value));

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--offline") && args.every(arg => ["--offline","--products"].includes(arg))) {
    if (args.includes("--products")) return runProducts();
    let success = true;
    for (const profile of profiles) {
      const scores = profile.scores;
      const input = buildPersonalInput(getLibrary(), "full", { scores, typeCode:typeCodeOf(scores), stability:stabilityOf(scores) });
      const full = await generateReport(null, input);
      success &&= full.source === "fallback" && parseSections("full", full.sections) !== null;
      emit({event:"report", model:"offline", profile:profile.name, kind:"full", source:full.source, sections:full.sections});
    }
    emit({event:"summary", model:"offline", calls:0, success});
    return success;
  }
  if (args.length !== 2 || args[0] !== "--manual") throw Error("Use --offline or --manual KIND");
  const kind = args[1];
  const sample = productCases().find(c => c.input.kind === kind);
  const scores = profiles[0]!.scores;
  const input = kind === "full" ? buildPersonalInput(getLibrary(), "full", {
    scores, typeCode:typeCodeOf(scores), stability:stabilityOf(scores),
  }) : sample?.input;
  const { QA_API_KEY:apiKey, QA_FOLDER_ID:folderId } = process.env;
  if (!input || !apiKey || !folderId) throw Error("Missing QA configuration");
  const writer = createYandexCompatibleWriter({ apiKey, folderId, model:QA_CHALLENGER,
    fetchFn:manualQA("grani", input.kind, QA_CHALLENGER), onUsage:usage => emit({event:"usage", kind, ...usage}) });
  const report = await generateReport(writer, input, {attempts:2, timeoutMs:60_000});
  emit({event:"sample", kind, model:QA_CHALLENGER, source:report.source, sections:report.sections});
  return report.source === "ai";
}
main().then(ok => { if (!ok) process.exitCode = 1; }).catch(() => {
  emit({event:"blocked", reason:"Check QA mode, credentials and budget ledger"});
  process.exitCode = 1;
});
