import { z } from "zod";
import { portraitSeeds } from "@grani/content";
import { modelPersonalFacts, personalFacts, byPronounced, type PersonalScores } from "./input";
import { profileEvidence } from "./profile-evidence";
import { actionProblems } from "./full-advice";
import { hasStopWords, schemaFailure, RULE_GENDER, RULE_FIX, type PartCheck } from "./chapter-cards";
import { styleProblems } from "./chapter-style";
import { repeatsAny } from "./chapter-overlap";
import { parsePortrait, type PortraitSections } from "./sections";
import { extractJson } from "./validate";
import type { Prompt } from "./prompt";

const CONTEXT: Record<string,string> = {
  start: "Отметь предпочтительный порядок или новизну при начале дела.",
  talk: "Отметь, когда в разговоре легче выразить мысль.",
  load: "Зафиксируй один признак напряжения или усталости после события.",
  energy: "Отметь ощущения после общения или тихого занятия; не измеряй физиологическую энергию.",
  support: "Отметь условие, при котором договорённость ощущается приемлемой.",
};

// Each seed gets a different task; no generic trait exercise is reused across cards.
const EXAMPLES: Record<string, Record<"low"|"borderline"|"high", string>> = {
  "start": {
    "low": "В начале небольшого дела отметь, какая часть привычного порядка оказалась для тебя особенно важной и почему.",
    "borderline": "В начале двух разных дел отметь, что первым привлекло внимание — понятный порядок или новизна.",
    "high": "В следующий раз отметь, что именно привлекло внимание в новой идее: содержание, способ или возможный результат."
  },
  "talk": {
    "low": "После разговора отметь один момент, когда хотелось обдумать ответ, и что помогло почувствовать, что тебя услышали.",
    "borderline": "После двух разговоров отметь, в какой момент было легче выразить собственную позицию и почему.",
    "high": "После оживлённого разговора отметь один момент, который был важен именно для тебя, а не для темы обсуждения."
  },
  "load": {
    "low": "После непростой задачи запиши один момент, когда впервые появилось напряжение, и что происходило вокруг.",
    "borderline": "После двух разных нагрузок отметь, что больше влияло на ощущения: неопределённость, темп или объём задачи.",
    "high": "После насыщенного дня отметь один сигнал, по которому удалось различить обычную занятость и усталость."
  },
  "energy": {
    "low": "После спокойного занятия отметь, хочется ли продолжить его или сменить обстановку, и почему.",
    "borderline": "В два разных дня сравни ощущения после общения и тихого занятия, отметь уровень усталости.",
    "high": "После приятной встречи отметь, что именно понравилось: совместное дело, обмен впечатлениями или смена обстановки."
  },
  "support": {
    "low": "После общей договорённости отметь, какое одно условие сделало её приемлемой лично для тебя.",
    "borderline": "После двух договорённостей отметь, какое условие помогло почувствовать, что ожидания понятны.",
    "high": "После совместного дела отметь один момент, когда собственные ожидания совпали с ожиданиями другого человека."
  }
};

export function portraitEditorial(result: PersonalScores) {
  const facts=personalFacts(result), sorted=byPronounced(facts.traits);
  const expressed=sorted.filter(f=>f.level!=="borderline");
  const headline=expressed.length===0 ? "Ответы не выделяют выраженных полюсов: полезно проверить, что подходит в конкретных ситуациях" : "В ответах "+(expressed.length===1?"выделяется ":"выделяются ")+expressed.slice(0,2).map(f=>"«"+f.label+"» ("+f.score+"/100)").join(" и ")+"; это ориентиры для наблюдения";
  const seeds=portraitSeeds().map(seed=>{
    const relevant=seed.traits.map(t=>facts.traits.find(f=>f.trait===t)!);
    const context: Record<string,string> = {start:"В начале дела могут иметь значение и выбор подхода, и отношение к порядку.",talk:"Темп общения и готовность учитывать другую позицию — разные стороны контакта.",load:"Под нагрузкой важно различать эмоциональную реакцию и внешние обстоятельства; одна шкала не предсказывает, как пройдёт конкретное событие.",energy:"Условия, в которых приятно проводить время, могут быть неодинаковыми.",support:"В совместном деле важны как собственные ожидания, так и формат договорённостей."};
    const label=(f:typeof relevant[number]) => f.label+" — "+f.score+"/100";
    const levels={low:"ниже середины",borderline:"вблизи середины",high:"выше середины"};
    // Seeds may reference a single scale (load) or a combination; never invent a second fact.
    const lead=context[seed.id]+" "+relevant.map(f=>label(f)+" ("+levels[f.level]+")").join(", ")+".";
    return {id:seed.id,title:seed.title,lead,focus:CONTEXT[seed.id]!,example:EXAMPLES[seed.id]![relevant[0]!.level]};
  });
  return {headline,seeds};
}
export function buildEditorialPortraitPrompt(result: PersonalScores): Prompt {
  const {seeds}=portraitEditorial(result);
  return {system:[
    "Ты — редактор сервиса «Грани». Пиши на «ты». Объяснение баллов и заголовок уже составлены программно. Не пересказывай lead и не добавляй выводов о человеке.",
    "Середина шкалы не доказывает гибкость. Балл отражает склонность, а не навык. Для каждого seed напиши только одно конкретное наблюдение за собственными предпочтениями от 65 до 135 знаков, с наблюдаемым результатом. Учитывай focus и example: это проверенный конкретный шаг для данной темы и уровня, его можно использовать как есть или уточнить. При среднем балле предложи сравнение или наблюдение. Это не инструкция по решению проблемы и не недельный дневник: только короткая рефлексия после конкретного опыта. Начни с действия или краткого условия ситуации, затем используй один из глаголов «отметь», «запиши», «сравни», «назови». Назови наблюдаемый признак, условие, вопрос или ощущение. Цель — 85–110 знаков, без дополнительных мыслей. Не повторяй действия, не предполагая наличие работы или партнёра.",
    RULE_GENDER,RULE_FIX,
    'Ответ только JSON {"blocks":[{"seed":"id","action":"конкретный шаг"}]}. Ровно 5 объектов по порядку seeds (start, talk, load, energy, support), без headline и без других полей. Не выводи размышления.'
  ].join("\n\n"),user:JSON.stringify({mode:"portrait_advice",facts:modelPersonalFacts(personalFacts(result)),evidence:profileEvidence(personalFacts(result)),seeds})};
}
const schema=z.strictObject({blocks:z.array(z.strictObject({seed:z.string(),action:z.string().trim().min(65).max(135)})).length(5)});
export function validateEditorialPortrait(raw:string,result:PersonalScores):PartCheck<PortraitSections>{
  const json=extractJson(raw); if(json===undefined)return {ok:false,reason:"not_json",hint:"Верни только JSON с массивом blocks."};
  const parsed=schema.safeParse(json);if(!parsed.success)return schemaFailure(parsed.error);
  const {headline,seeds}=portraitEditorial(result), blocks=parsed.data.blocks;
  if(blocks.some((b,i)=>b.seed!==seeds[i]!.id))return {ok:false,reason:"seeds",hint:"Верни пять блоков по порядку seeds."};
  if(hasStopWords(parsed.data)) return {ok:false,reason:"stop_words"};
  const actions=blocks.map(b=>b.action);
  const rejected=blocks.map((b,i)=>({seed:b.seed,problems:[...actionProblems(actions[i]!),...styleProblems([actions[i]!],Infinity)]})).filter(b=>b.problems.length);
  if(rejected.length)return {ok:false,reason:"style",detail:[...new Set(rejected.flatMap(b=>b.problems))].join(","),hint:"Исправь блоки "+rejected.map(b=>b.seed+": "+b.problems.join(", ")).join("; ")+". Для этих блоков возьми example как основу: сохрани конкретный глагол и предмет наблюдения, переформулируй только уточнения. Верни все пять блоков, остальные не меняй. Только JSON."};
  if(actions.some((a,i)=>repeatsAny(a,actions.filter((_,j)=>i!==j))))return {ok:false,reason:"repeat",hint:"Для каждого блока выбери отдельный эксперимент."};
  const sections=parsePortrait({version:1,headline,blocks:blocks.map((b,i)=>({seed:b.seed,title:seeds[i]!.title,text:seeds[i]!.lead+(seeds[i]!.lead.length<100?" Это не прогноз реакции под нагрузкой.":"")+" "+b.action}))});
  return sections?{ok:true,value:sections}:{ok:false,reason:"schema",hint:"Соблюдай длину и порядок."};
}
