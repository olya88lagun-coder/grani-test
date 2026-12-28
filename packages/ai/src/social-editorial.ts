import { traitLevel, type Trait, type TraitLevel } from "@grani/core";
import { findStopWords } from "@grani/content";
import { z } from "zod";
import type { ReportInput, PairFact } from "./input";
import type { Prompt } from "./prompt";
import { parseSections, type PairSections, type FriendsSections } from "./sections";
import { extractJson } from "./validate";
import { repeatsAny } from "./chapter-overlap";
import { styleProblems } from "./chapter-style";
import { claimFeedback, reviewClaims } from "./claim-review";

type PairInput=Extract<ReportInput,{kind:"pair"}>;
type FriendsInput=Extract<ReportInput,{kind:"friends"}>;
type Input=PairInput|FriendsInput;
const KEYS=["similar","differences","conflicts","home_money","support"] as const;
const POLES:Record<Trait,Record<TraitLevel,string>>={
  openness:{low:"интерес к знакомому",borderline:"явный полюс не выделен",high:"интерес к новому"},
  conscientiousness:{low:"предпочтение свободного порядка",borderline:"явный полюс не выделен",high:"предпочтение ясной организации"},
  extraversion:{low:"предпочтение менее интенсивного общения",borderline:"явный полюс не выделен",high:"интерес к активному общению"},
  agreeableness:{low:"ориентация на собственную позицию",borderline:"явный полюс не выделен",high:"ориентация на сотрудничество"},
  stability:{low:"более выраженная реакция на напряжение",borderline:"явный полюс не выделен",high:"менее выраженная реакция на напряжение"},
};
const describe=(f:PairFact)=>{
  const [a,b]=[traitLevel(f.a),traitLevel(f.b)];
  const levels=a===b ? POLES[f.trait][a] : POLES[f.trait][a]+" и "+POLES[f.trait][b];
  return `${f.label} (${f.a} и ${f.b} из 100): ${levels}.`;
};
function pairBase(input:PairInput):PairSections{
  const facts=input.pair.traits;
  const order=[...facts].sort((a,b)=>Math.abs(a.a-a.b)-Math.abs(b.a-b.b));
  const close=order.filter(f=>Math.abs(f.a-f.b)<=10);
  const far=[...order].reverse().filter(f=>Math.abs(f.a-f.b)>=20);
  const get=(trait:Trait)=>describe(facts.find(f=>f.trait===trait)!);
  return {
    similar:(close.length?`Ближе всего ответы по ${close.slice(0,2).map(f=>`шкале «${f.label}» (${f.a} и ${f.b})`).join(" и ")}.`:"По пяти шкалам нет близких баллов в пределах десяти пунктов.")+" Сходство результатов не устанавливает общие ценности, привычки или вкусы. Это повод уточнить, какие ожидания совпадают на практике.",
    differences:(far.length?far.slice(0,2).map(describe).join(" "):"Нет расхождений от двадцати баллов; это не означает одинаковых реакций.")+" Различия в баллах — ориентиры, а не прогноз поступков. Важно проверить их в совместном выборе и личном пространстве.",
    conflicts:get("agreeableness")+" "+get("stability")+" Эти шкалы не предсказывают частоту ссор и не определяют, кто прав. При разногласии важнее согласовать форму разговора.",
    home_money:get("conscientiousness")+" "+get("openness")+" По ответам невозможно установить распределение бюджета, обязанностей или отношение к накоплениям. Уточните правила вместе.",
    support:get("extraversion")+" "+get("stability")+" Это не сведения о том, какая помощь нужна в трудный момент. Реальный способ поддержки стоит выяснять прямо.",
  };
}
function friendsBase(input:FriendsInput):string {
  const lines=input.friends.traits.map(f=>`${f.label}: самооценка — ${f.self}/100, средняя оценка друзей — ${f.friends}/100.`);
  return [`Сопоставлены твои ответы и средние ответы друзей (${input.friends.count}). Это две точки зрения, а не проверка того, кто прав.`,...lines,"Средние баллы не доказывают ни выраженный полюс, ни гибкость. Совпадения и различия стоит уточнять на примерах поведения."].join("\n\n");
}
export function buildSocialAdvicePrompt(input:Input):Prompt{
  const pair=input.kind==="pair";
  const base=pair?pairBase(input):friendsBase(input);
  return {system:[
    "Ты редактор сервиса самопознания «Грани». "+(pair?"Пиши по-русски, на «вы», обращаясь к двоим.":"Пиши по-русски, на «ты»."),
    "Редакционные выводы уже сформированы по баллам, они переданы во входе conclusions. Не переписывай, не повторяй и не дополняй их. Твоя задача — только практические эксперименты, вопросы и готовые реплики, основанные на теме. Не делай утверждений о характере, навыках, ценностях, прошлом или поведении людей. Не употребляй технические названия типа, английские слова и ярлыки.",
    pair?"В каждой секции дай отдельный способ проверки: similar — совместный выбор; differences — обсуждение разных предпочтений; conflicts — разговор при несогласии; home_money — бытовая договорённость; support — просьба о поддержке. Начинай с конкретного действия во множественном числе: обсудите, сравните, спросите, предложите. Избегай третьего участника, повтора вопросов и пересказа баллов.":"Предложи 2–3 разных вопроса к друзьям о конкретных примерах, способ сравнить их с собственным наблюдением. Начни с конкретного действия: спроси, запиши, сравни. Не объявляй чьи-либо оценки истинными.",
    "Пиши естественно; без диагнозов и оценки личности, без обещаний, без родовых форм. Содержание — только то, что можно попробовать или обсудить. Один короткий абзац на поле, 200–550 знаков.",
    pair?'Верни только JSON с пятью строками: {"similar":"совместный выбор","differences":"сравнение предпочтений","conflicts":"разговор при несогласии","home_money":"бытовая договорённость","support":"просьба о поддержке"}.':'Верни только JSON {"text":"практический эксперимент и вопросы"}.' 
  ].join("\n\n"), user:JSON.stringify({mode:pair?"pair_advice":"friends_advice",conclusions:base})};
}
const item=z.string().trim().min(140).max(750);
const PairAdvice=z.strictObject({similar:item,differences:item,conflicts:item,home_money:item,support:item});
const FriendAdvice=z.strictObject({text:item});
type Result={ok:true;sections:PairSections|FriendsSections}|{ok:false;reason:"not_json"|"schema"|"stop_words"|"style"|"claims";hint?:string};
const ACTION=/^[«"\s]*(?:обсуд|сравн|спрос|предлож|проверь|проверьте|выбер|договор|запиш|уточн|попрос|назов|попроб|начн|раздел|отмет|понаблюд|состав|зафикс|возьм|постав|выдел|перескаж)/iu;
export function validateSocialAdvice(input:Input,raw:string):Result{
  const json=extractJson(raw);if(json===undefined)return {ok:false,reason:"not_json"};
  const parsed=input.kind==="pair"?PairAdvice.safeParse(json):FriendAdvice.safeParse(json);
  if(!parsed.success)return {ok:false,reason:"schema",hint:"Верни только указанные поля, по 200–550 знаков."};
  const entries=Object.entries(parsed.data);
  if(entries.some(([,text])=>findStopWords(text).length))return {ok:false,reason:"stop_words"};
  const claims=reviewClaims(entries.map(([path,text])=>({path,text})));
  if(claims.length)return {ok:false,reason:"claims",hint:claimFeedback(claims).hint};
  const bad=entries.filter(([,t])=>!ACTION.test(t)||styleProblems([t],Infinity).length||/\b(?:calm|sensitive|borderline)\b/iu.test(t)||/(?:ты|вы|вам|тебе)\s+(?:всегда|никогда|умеете|умеешь|свойственно|привыкли)/iu.test(t));
  if(bad.length)return {ok:false,reason:"style",hint:"Начни с конкретного действия, не описывай людей: "+bad.map(([path])=>path).join(", ")};
  if(entries.some(([key,text])=>repeatsAny(text,entries.filter(([k])=>k!==key).map(([,v])=>v))))return {ok:false,reason:"style",hint:"В каждой секции нужен отдельный эксперимент, без дублей."};
  if(input.kind==="pair"){
    const base=pairBase(input), advice=parsed.data as z.infer<typeof PairAdvice>;
    const sections=parseSections("pair",Object.fromEntries(KEYS.map(k=>[k,base[k]+"\n\n"+advice[k]])));
    return sections?{ok:true,sections}:{ok:false,reason:"schema"};
  }
  const sections=parseSections("friends",{text:friendsBase(input)+"\n\n"+(parsed.data as z.infer<typeof FriendAdvice>).text});
  return sections?{ok:true,sections}:{ok:false,reason:"schema"};
}

export const PAIR_FALLBACK:PairSections={
 similar:"Обсудите два варианта совместного вечера: знакомый и новый. Каждый по очереди называет один критерий выбора; затем выберите вариант, который устроит обоих, и после вечера коротко сверяйте впечатления.",
 differences:"Предложите друг другу по одному варианту занятия на выходные. Уточните, что привлекает в каждом варианте, и договоритесь, как чередовать их или выделить отдельное время.",
 conflicts:"Договоритесь сначала назвать одну потребность, затем пересказать услышанное. Если нужна пауза, согласуйте время возвращения к теме. В конце сформулируйте одно совместное решение.",
 home_money:"Обсудите одну категорию общих расходов и одно бытовое дело. Запишите согласованное правило на неделю, затем сравните, насколько оно удобно каждому. Не принимайте решение за другого.",
 support:"Спросите друг друга, что сейчас было бы полезнее: выслушать, помочь с задачей или дать время наедине. После выбранного действия уточните, стало ли комфортнее и чего ещё не хватило.",
};
export function socialFallback(input:Input):PairSections|FriendsSections {
 if(input.kind==="pair"){
   const base=pairBase(input);
   return Object.fromEntries(KEYS.map(k=>[k,base[k]+"\n\n"+PAIR_FALLBACK[k]])) as PairSections;
 }
 return {text:friendsBase(input)+"\n\nСпроси друзей о двух разных недавних ситуациях: что конкретно они заметили в твоих действиях? Запиши их примеры отдельно от оценки и сравни с собственным наблюдением. Не ищи единственно правильный взгляд."};
}
