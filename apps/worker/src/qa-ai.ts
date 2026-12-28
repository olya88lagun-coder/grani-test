import { createYandexCompatibleWriter, createGigaChatWriter, QA_CHALLENGER, repeatsAny, parseSections, buildPersonalInput, generateReport, generatePortrait, generateLifeCards, type GenerateLog, type ReportWriter } from "@grani/ai";
import { getLibrary } from "@grani/content/data";
import { stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { createWriter, createPaidWriter } from "./ai";
import { runProducts } from "./qa-products";
import { readWorkerEnv } from "./env";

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
async function run(model: string, offline: boolean, env: ReturnType<typeof readWorkerEnv> | null) {
  const library = getLibrary();
  const models = new Set<string>();
  // Record only the requested public model name, never headers, credentials, or folder IDs.
  const observedFetch: typeof fetch = (input, init) => {
    if (typeof init?.body === "string") {
      try {
        const body = JSON.parse(init.body) as { model?: string; modelUri?: string };
        if (body.model === "GigaChat" || body.model === "GigaChat-2-Max") models.add(body.model);
        if(body.model?.endsWith("/"+QA_CHALLENGER)) models.add(QA_CHALLENGER);
        if (body.modelUri?.endsWith("/yandexgpt/latest")) models.add("yandexgpt/latest");
      } catch { /* OAuth form body is not JSON. */ }
    }
    return fetch(input, init);
  };
  let inputTokens=0, outputTokens=0, cachedTokens=0, usageResponses=0;
  const cost=()=>({inputTokens,outputTokens,cachedTokens,usageResponses,estimatedRub:Math.round((inputTokens*0.3+outputTokens*0.5)*100)/100000});
  const writer = !env ? null : model === "baseline" ? createWriter(env.ai, observedFetch) : model === QA_CHALLENGER && env.ai.provider === "yandex" ? createYandexCompatibleWriter({apiKey:env.ai.apiKey,folderId:env.ai.folderId,model,fetchFn:observedFetch,onUsage:usage=>{inputTokens+=usage.inputTokens;outputTokens+=usage.outputTokens;cachedTokens+=usage.cachedTokens??0;usageResponses++;}}) : model === "GigaChat-2-Max" && process.env.GIGACHAT_AUTH_KEY ? createGigaChatWriter({authKey:process.env.GIGACHAT_AUTH_KEY,scope:process.env.GIGACHAT_SCOPE??"GIGACHAT_API_PERS",model,fetchFn:observedFetch}) : null;
  if(!offline&&!writer){emit({event:"candidate_unavailable",model,reason:"credentials_unavailable"});return false;}
  let requests = 0;
  const measured: ReportWriter | null = writer ? {
    name: writer.name,
    complete(prompt, signal) {
      requests += 1;
      return writer.complete(prompt, signal);
    },
  } : null;
  emit({ event: "configuration", strategy: "editorial-v2-model-comparison", model, offline, provider: env?.ai.provider ?? "none", portraitV1: env?.portraitV1 ?? false, lifeCardsV1: env?.lifeCardsV1 ?? false });
  let failed = !offline && !writer;
  let successfulSections=0,firstPassSections=0,completeProfiles=0;
  const selectedProfiles=model===QA_CHALLENGER?[...profiles,...profiles.slice(0,2).map(p=>({...p,name:"repeat-"+p.name}))]:profiles;
  const started=Date.now();
  for (const profile of selectedProfiles) {
    const beforeSuccess=successfulSections;
    const prevCost=cost(); const profileStart=Date.now();const prevCalls=requests;
    const result = { scores: profile.scores, typeCode: typeCodeOf(profile.scores), stability: stabilityOf(profile.scores) };
    const ctx = { library, result };
    const log: GenerateLog = (message, extra) => {
      // The production generator's raw model answers and errors must not be included in logs.
      const reason = typeof extra.reason === "string" ? extra.reason : "";
      const safeReason = reason.startsWith("error:") ? (reason.match(/responded (\d{3})/)?.[0] ?? (reason.includes("output truncated")?"output_truncated":reason.includes("answer has no text")?"empty_answer":"provider_error")) : /^[a-z0-9_ -]{1,80}$/i.test(reason) ? reason : undefined;
      const safeStyleCodes = new Set(["hedges", "empty_phrase", "past_claim", "gendered", "repeat", "no_action_verb", "no_observable_detail", "unsupported_claim", "not_dialogue", "duplicate_phrase", "deadline_reassurance"]);
      const detail = typeof extra.detail === "string" ? extra.detail.split(",").filter((code) => safeStyleCodes.has(code)) : [];
      const forgiven = Array.isArray(extra.forgiven) ? extra.forgiven.filter((code: unknown) => typeof code === "string" && safeStyleCodes.has(code)) : [];
      emit({ event: "diagnostic", model, profile: profile.name, message, kind: extra.kind, part: extra.part, attempt: extra.attempt, reason: safeReason, ...(detail.length ? { detail } : {}), ...(forgiven.length ? { forgiven } : {}) });
    };
    let start = Date.now(), before = requests;
    const full = await generateReport(measured, buildPersonalInput(library, "full", result), { log, attempts: 3, timeoutMs: 60_000 });
    emit({ event: "report", model, profile: profile.name, scores: profile.scores, kind: "full", source: full.source, attempts: full.attempts, calls: requests - before, elapsedMs: Date.now() - start, sections: full.sections });
    if(full.source==="ai"){successfulSections++;if(requests-before===1)firstPassSections++;}
    if (!offline && full.source !== "ai") failed = true;
    const fullActions=parseSections("full", full.sections)?.blind_spots.map(s=>s.tip)??[];
    let portraitTexts:string[]=[];
    for (const kind of ["portrait", "life"] as const) {
      const enabled = kind === "portrait" ? env?.portraitV1 : env?.lifeCardsV1;
      if (!enabled || !measured) {
        emit({ event: "report", model, profile: profile.name, kind, source: enabled ? "unavailable" : "disabled" });
        if (!offline) failed = true;
        continue;
      }
      start = Date.now();
      before = requests;
      const generated = kind === "portrait" ? await generatePortrait(measured, ctx, { log, attempts: 3, timeoutMs: 60_000 }) : await generateLifeCards(measured, ctx, { log, attempts: 3, timeoutMs: 60_000 });
      emit({ event: "report", model, profile: profile.name, scores: profile.scores, kind, source: generated ? "ai" : "unavailable", attempts: generated?.attempts, calls: requests - before, elapsedMs: Date.now() - start, sections: generated?.sections });
      if (!generated) failed = true;
      else {successfulSections++;if(requests-before===(kind==="life"?2:1))firstPassSections++;}
      if(kind==="portrait"&&generated) portraitTexts=parseSections("portrait",generated.sections)?.blocks.map(b=>b.text)??[];
      if(kind==="life"&&generated){
        const lifeActions=parseSections("life",generated.sections)?.situations.map(s=>s.do)??[];
        emit({event:"cross_section_overlap",model,profile:profile.name,fullPortrait:fullActions.filter(a=>repeatsAny(a,portraitTexts)).length,lifeFull:lifeActions.filter(a=>repeatsAny(a,fullActions)).length,lifePortrait:lifeActions.filter(a=>repeatsAny(a,portraitTexts)).length});
      }
    }
    if(successfulSections-beforeSuccess===3)completeProfiles++;
    if(model===QA_CHALLENGER){
      const now=cost(), input=now.inputTokens-prevCost.inputTokens, output=now.outputTokens-prevCost.outputTokens;
      emit({event:"profile_cost",model,profile:profile.name,elapsedMs:Date.now()-profileStart,calls:requests-prevCalls,inputTokens:input,outputTokens:output,cachedTokens:now.cachedTokens-prevCost.cachedTokens,usageResponses:now.usageResponses-prevCost.usageResponses,estimatedRub:(input*0.3+output*0.5)/1000,estimatedWithReportedCacheRub:(input*0.3-(now.cachedTokens-prevCost.cachedTokens)*0.225+output*0.5)/1000,completeProfile:successfulSections-beforeSuccess===3,completeUsage:now.usageResponses-prevCost.usageResponses===requests-prevCalls});
    }
  }
  emit({ event: "summary", model, offline, provider: writer?.name ?? "none", models: [...models], calls: requests, elapsedMs:Date.now()-started, profiles:selectedProfiles.length, successfulSections,firstPassSections,completeProfiles, ...(model===QA_CHALLENGER?{cost:{...cost(),estimatedWithReportedCacheRub:(inputTokens*0.3-cachedTokens*0.225+outputTokens*0.5)/1000,completeUsage:usageResponses===requests,unmeasuredCalls:requests-usageResponses,rate:"RUB: 0.3/1000 input, 0.5/1000 output; no cache discount"}}:{}), success: !failed });
  return !failed;
}
async function main(){
  const offline=process.argv.includes("--offline");
  const env=offline?null:readWorkerEnv();
  if(process.argv.includes("--products")) {
    if(!await runProducts(env)) process.exitCode=1;
    return;
  }
  if(env) emit({event:"active_paid_model",model:createPaidWriter(env.ai,fetch)?.name??createWriter(env.ai,fetch)?.name??"none",reserve:createWriter(env.ai,fetch)?.name??"none"});
  const comparing=!offline&&process.argv.includes("--compare");
  const baseline=await run("baseline",offline,env);
  if(comparing){
    // Only existing worker credentials and synthetic scores; no production model switch.
    const challenger=await run(QA_CHALLENGER,false,env);
    if(!challenger)process.exitCode=1;
    if(process.env.GIGACHAT_AUTH_KEY) await run("GigaChat-2-Max",false,env);
    return;
  }
  if(!baseline)process.exitCode=1;
}
main().catch(() => {
  emit({ event: "fatal", reason: "configuration_or_generation_error" });
  process.exitCode = 1;
});
