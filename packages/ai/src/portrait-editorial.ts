import { z } from "zod";
import { portraitSeeds } from "@grani/content";
import { modelPersonalFacts, personalFacts, byPronounced, type PersonalScores } from "./input";
import { traitEvidence, profileEvidence } from "./profile-evidence";
import { guidanceFor } from "./editorial-guidance";
import { actionable } from "./full-advice";
import { hasStopWords, schemaFailure, RULE_GENDER, RULE_FIX, type PartCheck } from "./chapter-cards";
import { styleProblems } from "./chapter-style";
import { repeatsAny } from "./chapter-overlap";
import { parsePortrait, type PortraitSections } from "./sections";
import { extractJson } from "./validate";
import type { Prompt } from "./prompt";

const CONTEXT: Record<string,string> = {
  start: "Сравни варианты начала одного небольшого дела; не обещай успешное завершение.",
  talk: "Проверь, какой темп и способ обсуждения помогают высказать мысль и услышать ответ.",
  load: "Проверь один признак напряжения и один способ сделать задачу управляемой.",
  energy: "Сравни ощущения после двух занятий или способов общения; баллы не измеряют физиологическую энергию.",
  support: "Проверь, какие договорённости удобно давать и соблюдать; не обещай надёжность.",
};
export function portraitEditorial(result: PersonalScores) {
  const facts=personalFacts(result), sorted=byPronounced(facts.traits);
  const expressed=sorted.filter(f=>f.level!=="borderline");
  const headline=expressed.length===0 ? "Ответы не выделяют выраженных полюсов: полезно проверить, что подходит в конкретных ситуациях" : "В ответах "+(expressed.length===1?"выделяется ":"выделяются ")+expressed.slice(0,2).map(f=>"«"+f.label+"» ("+f.score+"/100)").join(" и ")+"; это ориентиры для наблюдения";
  const seeds=portraitSeeds().map(seed=>{
    const relevant=seed.traits.map(t=>facts.traits.find(f=>f.trait===t)!);
    const lead=relevant.map(f=>f.label+" — "+f.score+"/100: "+traitEvidence(f).observation+".").join(" ");
    return {id:seed.id,title:seed.title,lead,focus:CONTEXT[seed.id]!,guidance:relevant.map(f=>({trait:f.trait,level:f.level,experiment:guidanceFor(f).experiment}))};
  });
  return {headline,seeds};
}
export function buildEditorialPortraitPrompt(result: PersonalScores): Prompt {
  const {seeds}=portraitEditorial(result);
  return {system:[
    "Ты — редактор сервиса «Грани». Пиши на «ты». Объяснение баллов и заголовок уже составлены программно. Не пересказывай lead и не добавляй выводов о человеке.",
    "Середина шкалы не доказывает гибкость. Балл отражает склонность, а не навык. Для каждого seed напиши только одно конкретное действие от 65 до 135 знаков, с наблюдаемым результатом. Учитывай guidance и focus. При среднем балле предложи сравнение или наблюдение. Начни с глагола действия. Не повторяй действия, не предполагая наличие работы или партнёра.",
    RULE_GENDER,RULE_FIX,
    'Ответ только JSON {"blocks":[{"seed":"id","action":"конкретный шаг"}]}. Ровно 5 объектов по порядку seeds, без headline и без других полей.'
  ].join("\n\n"),user:JSON.stringify({mode:"portrait_advice",facts:modelPersonalFacts(personalFacts(result)),evidence:profileEvidence(personalFacts(result)),seeds})};
}
const schema=z.strictObject({blocks:z.array(z.strictObject({seed:z.string(),action:z.string().trim().min(65).max(135)})).length(5)});
export function validateEditorialPortrait(raw:string,result:PersonalScores):PartCheck<PortraitSections>{
  const json=extractJson(raw); if(json===undefined)return {ok:false,reason:"not_json"};
  const parsed=schema.safeParse(json);if(!parsed.success)return schemaFailure(parsed.error);
  const {headline,seeds}=portraitEditorial(result), blocks=parsed.data.blocks;
  if(blocks.some((b,i)=>b.seed!==seeds[i]!.id))return {ok:false,reason:"seeds",hint:"Верни пять блоков по порядку seeds."};
  if(hasStopWords(parsed.data)) return {ok:false,reason:"stop_words"};
  const actions=blocks.map(b=>b.action);
  if(actions.some(a=>!actionable(a)||styleProblems([a],Infinity).length))return {ok:false,reason:"style",hint:"Пиши конкретный шаг без родовых форм, оценок характера и утверждений о прошлом."};
  if(actions.some((a,i)=>repeatsAny(a,actions.filter((_,j)=>i!==j))))return {ok:false,reason:"repeat",hint:"Для каждого блока выбери отдельный эксперимент."};
  const sections=parsePortrait({version:1,headline,blocks:blocks.map((b,i)=>({seed:b.seed,title:seeds[i]!.title,text:seeds[i]!.lead+(seeds[i]!.lead.length<100?" Это не прогноз реакции под нагрузкой.":"")+" "+b.action}))});
  return sections?{ok:true,value:sections}:{ok:false,reason:"schema",hint:"Соблюдай длину и порядок."};
}
