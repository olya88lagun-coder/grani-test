import { type ChapterKind, type Trait, type TraitLevel } from "@grani/core";
import { z } from "zod";
import { partSeeds, schemaFailure, hasStopWords, reviewStyle, styleFailure, RULE_GENDER, RULE_FIX, type ChapterCardsContext, type ChapterPart, type PartCheck, type OverviewPart, type SituationsPart } from "./chapter-cards";
import { personalFacts, type TraitFact } from "./input";
import { cardsShape, SituationSchema, sectionStrings } from "./sections";
import { extractJson } from "./validate";
import { repeatsAny } from "./chapter-overlap";
import { reviewClaims, claimFeedback } from "./claim-review";
import type { Prompt } from "./prompt";

type Context = ChapterCardsContext & { kind: ChapterKind };
const TONES: Record<Trait, Record<TraitLevel, string>> = {
  openness: {low:"интерес к проверенным подходам",borderline:"выбор между знакомым и новым остаётся открытым",high:"интерес к новым подходам"},
  conscientiousness: {low:"предпочтение менее жёсткого порядка",borderline:"удобный объём планирования ещё предстоит выяснить",high:"предпочтение ясной организации"},
  extraversion: {low:"предпочтение менее интенсивного общения",borderline:"предпочтительный формат общения не определён",high:"интерес к активному общению"},
  agreeableness: {low:"ориентация на собственную позицию",borderline:"выбор между согласием и защитой позиции открыт",high:"ориентация на сотрудничество"},
  stability: {low:"более выраженная реакция на напряжение",borderline:"сила реакции на напряжение не определена",high:"менее выраженная реакция на напряжение"},
};
const signal = (f: TraitFact) => TONES[f.trait][f.level];

const AREAS: Record<ChapterKind, { main: Trait; second: Trait; headlines: Record<TraitLevel,string>; check: string; observers: string }> = {
  chapter_money: {main:"conscientiousness",second:"openness",headlines:{low:"Деньги: сравни свободный темп с простым финансовым ориентиром",borderline:"Деньги: найди подходящий баланс между планом и свободой выбора",high:"Деньги: проверь, какой объём планирования помогает принимать решения"},check:"Сравни правила для обязательных расходов и небольших экспериментов; баллы не устанавливают привычки, доход или финансовые цели.",observers:"Попроси близкого вспомнить конкретный разговор о расходах. Что было понятно, а что осталось невысказанным: сумма, срок или возможность отказаться? Это поможет сверить впечатление, а не угадывать его."},
  chapter_conflict: {main:"agreeableness",second:"extraversion",headlines:{low:"Разногласия: как обозначить свою позицию и услышать другую сторону",borderline:"Разногласия: найди удобный способ обозначать границы и договариваться",high:"Разногласия: как искать согласие, не теряя собственной позиции"},check:"Проверь, в каких разговорах удобнее уточнить смысл, обозначить границу или предложить паузу. Ответы не предсказывают ссоры и тон голоса.",observers:"Спроси собеседника, как звучала одна конкретная реплика при несогласии. Сверьте, что каждый услышал и что осталось неясным. Так можно отличить намерение от впечатления без выводов о чужих мыслях."},
  chapter_stress: {main:"stability",second:"conscientiousness",headlines:{low:"Напряжение: замечай сигналы и выбирай посильный следующий шаг",borderline:"Напряжение: выясни, какие обстоятельства влияют на твою реакцию",high:"Напряжение: сверяй нагрузку с реальным запасом сил"},check:"Отметь, когда меняются ощущения, темп или список дел, и сравни способы отдыха. Причины стресса и запас сил нельзя определить по баллам.",observers:"Уточни у близкого, что он замечает в конкретный напряжённый день, а затем сравни с собственным ощущением. Спросите друг друга, удобнее ли сейчас помощь с делом, разговор или тишина."},
  chapter_relationships: {main:"extraversion",second:"agreeableness",headlines:{low:"Близость: как подобрать удобный формат общения и личного пространства",borderline:"Близость: выясни, какой формат общения и договорённостей подходит тебе",high:"Близость: как сочетать интерес к общению и уважение к границам"},check:"Сравни совместное время, личное пространство и способы обсуждать просьбы. Баллы не определяют стиль привязанности, чувства или качество отношений.",observers:"Предложи близкому вспомнить одну ситуацию, когда потребовалась поддержка. Спросите, что каждый заметил и чего ожидал: разговора, помощи или пространства. Не считай ответы теста доказательством этих ожиданий."},
};
const COMPARISONS: Record<ChapterKind, readonly string[]> = {
  chapter_money:["Проверь, как меняется решение при заранее названной сумме и при просьбе без срока.","Сравни решение после сверки расходов и решение сразу.","Отметь, что меняет настроение: покупка, пауза или другое занятие.","Сравни знакомый вариант с небольшим обратимым экспериментом.","Испытай краткий учёт и более подробный план, сравнив удобство.","Уточни личную границу и условия общих расходов."],
  chapter_conflict:["Сравни разговор сразу и короткую паузу перед ответом.","Проверь, что помогает обозначить границу при резком тоне.","Отдели собственный интерес от общей задачи.","Проверь замечание на конкретном примере, отделяя содержание от тона.","Сравни разные способы возвращаться к разговору после паузы.","Уточни, одинаково ли стороны поняли результат разговора."],
  chapter_stress:["Сравни признаки напряжения в теле и в делах.","Проверь, помогает ли сокращение списка при росте нагрузки.","Различай условия ожидания и то, что можно изменить сейчас.","Сравни ощущения после тишины и смены обстановки.","Уточни, какой формат просьбы делает поддержку доступнее.","Заметь, какие повседневные опоры легче сохранить под нагрузкой."],
  chapter_relationships:["Сравни впечатления от короткой встречи и переписки.","Уточни потребность в совместном и отдельном времени.","Проверь, как меняется разговор после ясной просьбы.","Спроси, какой вид помощи нужен в этот момент.","Сравни явную договорённость и решение по обстоятельствам.","Проверь, как обозначить границу, не оценивая другого человека."],
};
const SCENES: Record<ChapterKind, readonly string[]> = {
  chapter_money:["Представь: знакомый просит помочь деньгами, а сумма и срок возврата пока не оговорены.","Представь: появляется незапланированный расход, решение нужно принять в ближайшее время.","Представь: после насыщенного дня хочется что-то купить, хотя покупка не была запланирована.","Представь: появляется новое предложение, и нужно решить, стоит ли пробовать его на небольшой сумме.","Представь: за обычную неделю появляются разные расходы, которые хочется собрать в понятную картину.","Представь: вы обсуждаете общие расходы и замечаете, что ожидания относительно суммы различаются."],
  chapter_conflict:["Представь: во время разговора становится ясно, что ваши взгляды на важный вопрос расходятся.","Представь: собеседник говорит резко. Нужно услышать содержание и обозначить допустимый тон.","Представь: предлагают решение, которое тебе не подходит, и нужно объяснить, почему.","Представь: звучит замечание о твоей работе, но в нём смешаны оценка и конкретный пример.","Представь: спор не удаётся закончить сразу. Нужно договориться о паузе и возвращении к теме.","Представь: разговор окончен, но остаётся проверить, одинаково ли вы поняли следующий шаг."],
  chapter_stress:["Представь: после нескольких дел подряд нужно решить, продолжать работу или сделать короткую паузу.","Представь: одновременно появляется несколько задач, и не все можно завершить сегодня.","Представь: важный ответ пока не приходит, а решение зависит от обстоятельств вне твоего контроля.","Представь: после насыщенной недели появляется свободное время, и нужно выбрать способ отдыха.","Представь: часть нагрузки можно разделить с другим человеком, если удастся сформулировать просьбу.","Представь: дел стало больше, и привычный распорядок дня неожиданно изменился."],
  chapter_relationships:["Представь: знакомство хочется продолжить, но формат следующего общения пока не выбран.","Представь: вы планируете выходные, и нужно обсудить время вместе и время для отдельных занятий.","Представь: что-то в разговоре задело, и важно объяснить свои чувства без обвинений.","Представь: близкий рассказывает о трудности. Неочевидно, нужен ли совет, помощь или присутствие.","Представь: появилось бытовое дело, о котором важно договориться так, чтобы ожидания были понятны.","Представь: близкий просит о помощи, но нужно сверить просьбу со своими возможностями."],
};

function overview(ctx: Context): Omit<OverviewPart,"traps"> {
  const f=personalFacts(ctx.result).traits, area=AREAS[ctx.kind];
  const main=f.find(x=>x.trait===area.main)!, second=f.find(x=>x.trait===area.second)!;
  return {headline:area.headlines[main.level],summary:`В ответах: ${signal(main)} (${main.score}/100); ${signal(second)} (${second.score}/100). ${area.check}`,others_see:area.observers};
}
export function chapterEditorial(ctx: Context, part: ChapterPart) {
  const f=personalFacts(ctx.result).traits;
  return partSeeds(ctx.kind,part).map((seed,i)=>{
    const index=i+(part==="situations_b"?3:0);
    const relevant=seed.traits.map(t=>f.find(x=>x.trait===t)!);
    const why="В ответах: "+relevant.map(x=>`${signal(x)} (${x.score}/100)`).join("; ")+". "+COMPARISONS[ctx.kind][index]!;
    return {id:seed.id,title:seed.title,scene:SCENES[ctx.kind][index]!,why,traits:[...seed.traits],focus:seed.focus};
  });
}
export function buildChapterAdvicePrompt(ctx: Context, part: ChapterPart, avoid: readonly string[] = []): Prompt {
  const isOverview=part==="overview";
  return {system:[
    "Ты редактор «Граней». Пиши на русском, на «ты». Интерпретация шкал, заголовки и сценарии уже заданы редакцией. Не переписывай их и не добавляй сведений о личности. Баллы не доказывают привычки или поведение.",
    "Пиши конкретные, разные и выполнимые рекомендации для заданных ситуаций: условие, первый шаг, наблюдаемый результат. Не выдумывай события, суммы дохода, обязательства или диагнозы. Примеры — не факты.",
    "Для середины предложи проверку вариантов. При выраженной склонности учитывай её, не превращая в навык. Не повторяй готовые советы из avoid. Не используй клише, лишние пояснения и указания на пол.",
    RULE_GENDER,RULE_FIX,
    isOverview?'Верни только JSON {"traps":[{"trap":"условная ловушка, 20–200 знаков","instead":"конкретный способ проверить или изменить подход, 20–200 знаков"}]}. Ровно три разные ловушки. Формулируй их инфинитивом, не как привычки читателя.':
    'Верни только JSON {"situations":[{"seed":"id темы","say":["готовая реплика, 10–160 знаков"],"do":"конкретное действие, 40–260 знаков"}]}. Ровно по одному объекту на каждую тему в порядке seeds. say — 1–3 короткие реплики, которые можно произнести собеседнику; do — действие читателя. Не добавляй headline, title, scene, why, traits или другие поля.',
  ].join("\n\n"),user:JSON.stringify({mode:"chapter_advice",chapter:ctx.kind,overview:overview(ctx),seeds:chapterEditorial(ctx,part),avoid})};
}
const TrapAdvice=z.strictObject({traps:cardsShape.traps});
const CardAdvice=z.strictObject({situations:z.array(SituationSchema.pick({seed:true,say:true,do:true})).length(3)});
function validateAdviceStyle(value:unknown): PartCheck<true> {
  if(hasStopWords(value))return {ok:false,reason:"stop_words",hint:"Убери запрещённые темы."};
  const strings=sectionStrings(value);
  const review=reviewStyle(strings,Infinity,Infinity,false);
  // A gendered or biographical assertion is not forgiven on the final attempt.
  if(review.fail.length)return styleFailure(review);
  const issues=reviewClaims(strings.map((text,i)=>({path:"advice."+i,text})));
  if(issues.length)return {ok:false,reason:"claims",...claimFeedback(issues)};
  return {ok:true,value:true};
}
export function validateChapterTrapAdvice(raw:string,ctx:Context,final:boolean,avoid:readonly string[]=[]):PartCheck<OverviewPart>{
  const json=extractJson(raw);if(json===undefined)return {ok:false,reason:"not_json",hint:"Верни только JSON."};
  const parsed=TrapAdvice.safeParse(json);
  if(!parsed.success)return schemaFailure(parsed.error);
  const reviewed=validateAdviceStyle(parsed.data);if(!reviewed.ok)return reviewed;
  const actions=parsed.data.traps.map(t=>t.instead);
  if(!final && actions.some((t,i)=>repeatsAny(t,[...avoid,...actions.filter((_,j)=>i!==j)])))return {ok:false,reason:"repeat",hint:"Три разных способа действия."};
  return {ok:true,value:{...overview(ctx),traps:parsed.data.traps}};
}
export function validateChapterCardAdvice(raw:string,ctx:Context,part:ChapterPart,final:boolean,avoid:readonly string[]=[]):PartCheck<SituationsPart>{
  const json=extractJson(raw);if(json===undefined)return {ok:false,reason:"not_json",hint:"Верни только JSON."};
  const parsed=CardAdvice.safeParse(json);
  if(!parsed.success)return schemaFailure(parsed.error);
  const seeds=chapterEditorial(ctx,part);
  const cards=parsed.data.situations;
  if(cards.length!==seeds.length||cards.some((c,i)=>c.seed!==seeds[i]!.id))return {ok:false,reason:"seeds",hint:"Скопируй id в исходном порядке."};
  const reviewed=validateAdviceStyle(parsed.data);if(!reviewed.ok)return reviewed;
  const actions=cards.map(c=>c.do);
  if(!final && actions.some((t,i)=>repeatsAny(t,[...avoid,...actions.filter((_,j)=>i!==j)])))return {ok:false,reason:"repeat",hint:"Дай разные действия для каждой темы."};
  return {ok:true,value:{situations:cards.map((c,i)=>{const {title,scene,why,traits}=seeds[i]!;return {...c,title,scene,why,traits};})}};
}
