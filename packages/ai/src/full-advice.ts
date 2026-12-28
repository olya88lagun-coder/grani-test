import { z } from "zod";
import { TRAITS } from "@grani/core";
import { findStopWords } from "@grani/content";
import type { PersonalFacts } from "./input";
import { editorialFocus, editorialFull } from "./editorial-guidance";
import { styleProblems } from "./chapter-style";
import { repeatsAny } from "./chapter-overlap";
import { extractJson } from "./validate";
import { parseSections, type FullSections } from "./sections";
const schema = z.strictObject({ tips: z.array(z.strictObject({ trait: z.enum(TRAITS), action: z.string().trim().min(40).max(260) })).length(4) });

// Only an observable experiment is accepted in place of a vetted editorial experiment.
export function actionProblems(text: string): string[] {
  const problems: string[] = [];
  // An action can follow a situational clause. Do not reject a useful Russian
  // sentence merely because its first word is not in a small imperative list.
  if (!/(?<![а-яё])(?:запиш|выбер|сравн|назов|состав|зада|попрос|отмет|провер|попроб|раздел|предлож|возьм|сформулир|откро|определ|сдела|выпиш|уточн|договор|постав|найд|отлож|разбе|выдел|останов|спрос|оцени|засек|заплан|свер|замет|ответ|прочит|перескаж|посчита|вычерк|убер|выслуш|обознач|зафикс|остав|перечисл|сократ|повтор|дожд|перенес|провед|заверш|начн|реш|распредел|понаблюд|выясн|подготов|сохрани|откаж|поменя|перепиш|внес|подума|сопостав|закончи|измер|выслови|обсуд|прерви|разреш)[а-яё]*/iu.test(text)) problems.push("no_action_verb");
  if (!/(?:од(?:ин|на|но|ну|ного|ной|ним)|дв(?:а|е|ух|ум)|тр[иеё]|\d|запи[шс]|сравн|вопрос|критери|список|отмет|уточн|срок|пункт|пример|проверь|границ|пауз|врем|минут|результат|признак|шаг|выбор|вариант|фраз|ответ|сигнал|таймер|задач|услови|договор|план|ощущен|факт)/iu.test(text)) problems.push("no_observable_detail");
  if (/(?:ты (?:умеешь|способен|способна|всегда|никогда|склонен|склонна)|у тебя есть|тебе свойственно)/iu.test(text)) problems.push("unsupported_claim");
  return problems;
}
export function actionable(text: string): boolean {
  return actionProblems(text).length === 0;
}
export type AdviceCheck = { ok: true; sections: FullSections } | { ok: false; reason: "not_json" | "schema" | "stop_words" | "style"; hint?: string };
export function validateFullAdvice(raw: string, facts: PersonalFacts): AdviceCheck {
  const json = extractJson(raw);
  if (json === undefined) return {ok:false,reason:"not_json"};
  const parsed = schema.safeParse(json);
  if (!parsed.success) return {ok:false,reason:"schema",hint:"Нужны ровно четыре tips; в каждом только trait и action длиной 40–260 знаков. Проверь поля: "+parsed.error.issues.map(issue=>issue.path.filter(key=>typeof key==="number"||key==="tips"||key==="trait"||key==="action").join(".")).join(", ")+". Не возвращай дополнительный текст."};
  const focus = editorialFocus(facts), tips = parsed.data.tips;
  if (tips.some((tip,i)=>tip.trait!==focus[i]!.trait)) return {ok:false,reason:"schema",hint:"Порядок trait должен быть точно таким: "+focus.map(f=>f.trait).join(", ")+". Используй эти ID, не русские названия."};
  if (tips.some(tip=>findStopWords(tip.action).length)) return {ok:false,reason:"stop_words"};
  const actions=tips.map(tip=>tip.action);
  const bad=actions.flatMap((action,i)=>{const problems=[...actionProblems(action),...styleProblems([action],Infinity),...(repeatsAny(action,actions.filter((_,j)=>i!==j))?["repeat"]:[])];return problems.length?[focus[i]!.trait+": "+problems.join(", ")]:[];});
  if(bad.length) return {ok:false,reason:"style",hint:"Исправь только проблемные советы: "+bad.join("; ")+". Начни с конкретного наблюдаемого действия (запиши, отметь, сравни), сохрани горизонт нескольких дней и смысл experiment."};
  const base=editorialFull(facts);
  const sections=parseSections("full",{...base,blind_spots:base.blind_spots.map((spot,i)=>({...spot,tip:actions[i]!}))});
  return sections ? {ok:true,sections} : {ok:false,reason:"schema"};
}
