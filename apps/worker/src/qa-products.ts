import {
  buildFriendsInput, buildPairInput, buildPersonalInput, createYandexCompatibleWriter,
  generateChapterCards, generateReport, parseSections, QA_CHALLENGER, type GenerateLog,
  type GeneratedReport, type PersonalScores, type ReportInput, type ReportWriter,
} from "@grani/ai";
import { hasCardsFormat } from "@grani/content";
import { getLibrary } from "@grani/content/data";
import { CHAPTER_KINDS, compareWithFriends, stabilityOf, typeCodeOf, type ChapterKind, type TraitScores } from "@grani/core";
import { createWriter, createPaidWriter, usesPaidWriter } from "./ai";
import type { WorkerEnv } from "./env";

type Case = { name: string; input: ReportInput; chapter?: { kind: ChapterKind; result: PersonalScores } };
const emit = (value: unknown) => console.log(JSON.stringify(value));
const resultOf = (scores: TraitScores): PersonalScores => ({ scores, typeCode: typeCodeOf(scores), stability: stabilityOf(scores) });
const mixed = resultOf({ openness:85, conscientiousness:90, extraversion:25, agreeableness:35, stability:65 });
const neutral = resultOf({ openness:50, conscientiousness:50, extraversion:50, agreeableness:50, stability:50 });
const opposite = resultOf({ openness:20, conscientiousness:20, extraversion:80, agreeableness:80, stability:30 });

// No queue, database, payment, customer identifiers or customer scores.
function productCases(): Case[] {
  const library = getLibrary();
  const people = [{ name:"mixed", result:mixed }, { name:"neutral", result:neutral }];
  const chapters = people.flatMap(({name,result}) => CHAPTER_KINDS.map(kind => ({
    name, input:buildPersonalInput(library,kind,result), chapter:{kind,result},
  })));
  const pairs = [
    {name:"similar", input:buildPairInput(library,mixed.scores,mixed.scores)},
    {name:"contrasting", input:buildPairInput(library,mixed.scores,opposite.scores)},
    {name:"neutral", input:buildPairInput(library,neutral.scores,neutral.scores)},
  ];
  const friends = [
    {name:"mixed", input:buildFriendsInput(mixed,compareWithFriends(mixed.scores,[opposite.scores,neutral.scores,mixed.scores])!)},
    {name:"neutral", input:buildFriendsInput(neutral,compareWithFriends(neutral.scores,[neutral.scores,neutral.scores,neutral.scores])!)},
  ];
  return [...chapters,...pairs,...friends];
}

export async function runProducts(env: WorkerEnv | null): Promise<boolean> {
  const cases = productCases(), library = getLibrary();
  const offline = env === null;
  const baseline = env ? createWriter(env.ai,fetch) : null;
  const activePaid = env ? createPaidWriter(env.ai,fetch) : null;
  let inputTokens=0, outputTokens=0, cachedTokens=0, usageResponses=0;
  const challenger = env?.ai.provider === "yandex"
    ? createYandexCompatibleWriter({apiKey:env.ai.apiKey,folderId:env.ai.folderId,model:QA_CHALLENGER,fetchFn:fetch,
      onUsage:usage=>{inputTokens+=usage.inputTokens;outputTokens+=usage.outputTokens;cachedTokens+=usage.cachedTokens??0;usageResponses++;}})
    : null;
  const writers = offline ? [{label:"offline",writer:null}] : [{label:"reference-provider",writer:baseline},{label:QA_CHALLENGER,writer:challenger}];
  let allPassed=true;
  emit({event:"products_configuration",offline,chapterCardsV2:env?.chapterCardsV2??false,cases:cases.length,chapterWriter:activePaid?.name??baseline?.name??"none",pairFriendsWriter:activePaid?.name??baseline?.name??"none"});
  for(const {label,writer} of writers) {
    if(!offline&&!writer){emit({event:"products_unavailable",model:label});allPassed=false;continue;}
    let calls=0,accepted=0,firstPass=0,requiredCases=0,requiredAccepted=0;
    const measured:ReportWriter|null=writer?{name:writer.name,complete(prompt,signal){calls++;return writer.complete(prompt,signal);}}:null;
    const started=Date.now();
    for(const sample of cases) {
      const required=offline || label===QA_CHALLENGER || !(activePaid && usesPaidWriter(sample.input.kind));
      if(required) requiredCases++;
      const before=calls,start=Date.now(),beforeUsage={inputTokens,outputTokens,cachedTokens,usageResponses};
      const useCards=!!(measured&&env?.chapterCardsV2&&sample.chapter&&hasCardsFormat(sample.chapter.kind));
      const log:GenerateLog=(message,extra)=>emit({event:"product_diagnostic",model:label,profile:sample.name,kind:sample.input.kind,message,part:extra.part,attempt:extra.attempt,
        reason:typeof extra.reason==="string"&&/^[a-z0-9_ -]{1,80}$/i.test(extra.reason)?extra.reason:"provider_or_validation_error"});
      let generated:GeneratedReport;
      if(useCards&&measured&&sample.chapter) {
        const cards=await generateChapterCards(measured,{library,...sample.chapter},{log});
        generated=cards?{sections:cards.sections,source:"ai",attempts:cards.attempts}:await generateReport(null,sample.input,{log});
      } else {
        generated=await generateReport(measured,sample.input,{log,...(label===QA_CHALLENGER && usesPaidWriter(sample.input.kind)?{attempts:2}:{})});
      }
      const valid=parseSections(sample.input.kind,generated.sections)!==null;
      const ok=valid&&(offline?generated.source==="fallback":generated.source==="ai");
      if(ok){accepted++;if(required)requiredAccepted++;if(!offline&&calls-before===(useCards?3:1))firstPass++;}
      const tokens=label===QA_CHALLENGER?{inputTokens:inputTokens-beforeUsage.inputTokens,outputTokens:outputTokens-beforeUsage.outputTokens,cachedTokens:cachedTokens-beforeUsage.cachedTokens,usageResponses:usageResponses-beforeUsage.usageResponses}:null;
      emit({event:"product_report",model:label,provider:writer?.name??"none",profile:sample.name,kind:sample.input.kind,
        evidence:sample.input.kind==="pair"?sample.input.pair:sample.input.kind==="friends"?{traits:sample.input.friends.traits,count:sample.input.friends.count}:sample.input.facts.traits,
        required,format:useCards?"cards":"text",source:generated.source,valid,attempts:generated.attempts,calls:calls-before,elapsedMs:Date.now()-start,
        ...(tokens?{cost:{...tokens,completeUsage:tokens.usageResponses===calls-before,estimatedRub:(tokens.inputTokens*0.3+tokens.outputTokens*0.5)/1000,estimatedWithReportedCacheRub:(tokens.inputTokens*0.3-tokens.cachedTokens*0.225+tokens.outputTokens*0.5)/1000}}:{}),
        ...(valid?{sections:generated.sections}:{})});
    }
    const success=accepted===cases.length;
    const requiredSuccess=requiredAccepted===requiredCases;
    emit({event:"products_summary",model:label,provider:writer?.name??"none",cases:cases.length,accepted,firstPass,calls,elapsedMs:Date.now()-started,success,requiredCases,requiredAccepted,requiredSuccess,
      ...(label===QA_CHALLENGER?{cost:{inputTokens,outputTokens,cachedTokens,usageResponses,completeUsage:usageResponses===calls,estimatedRub:(inputTokens*0.3+outputTokens*0.5)/1000,estimatedWithReportedCacheRub:(inputTokens*0.3-cachedTokens*0.225+outputTokens*0.5)/1000}}:{})});
    allPassed&&=requiredSuccess;
  }
  return allPassed;
}
