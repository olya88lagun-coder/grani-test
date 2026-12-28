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
export function actionable(text: string): boolean {
  return /^(?:Перед|Когда|Если|При|В следующий|В дв[ауе]|На следующ|До |Во время|Запиши|Выбери|Сравни|Назови|Составь|Задай|Попроси|Отметь|Проверь|Попробуй|Раздели|Предложи|Возьми|Сформулируй|Открой|Определи|Сделай|Выпиши|Уточни|Договорись|Поставь|Найди|За |Раз |Отложи|Разбей|Выдели|Остановись|Спроси)/iu.test(text)
    && /(?:од(?:ин|на|но|ну|ного|ной)|дв[аеух]|тр[иеё]|\d|запи[шс]|сравн|вопрос|критери|список|отмет|уточн|срок|пункт|пример|проверь|границ|пауза|паузу)/iu.test(text)
    && !/(?:ты (?:умеешь|способен|способна|всегда|никогда|склонен|склонна)|у тебя есть|тебе свойственно)/iu.test(text);
}
export type AdviceCheck = { ok: true; sections: FullSections } | { ok: false; reason: "not_json" | "schema" | "stop_words" | "style" };
export function validateFullAdvice(raw: string, facts: PersonalFacts): AdviceCheck {
  const json = extractJson(raw);
  if (json === undefined) return {ok:false,reason:"not_json"};
  const parsed = schema.safeParse(json);
  if (!parsed.success) return {ok:false,reason:"schema"};
  const focus = editorialFocus(facts), tips = parsed.data.tips;
  if (tips.some((tip,i)=>tip.trait!==focus[i]!.trait)) return {ok:false,reason:"schema"};
  if (tips.some(tip=>findStopWords(tip.action).length)) return {ok:false,reason:"stop_words"};
  const actions=tips.map(tip=>tip.action);
  if(actions.some((action,i)=>!actionable(action)||styleProblems([action],Infinity).length||repeatsAny(action,actions.filter((_,j)=>i!==j)))) return {ok:false,reason:"style"};
  const base=editorialFull(facts);
  const sections=parseSections("full",{...base,blind_spots:base.blind_spots.map((spot,i)=>({...spot,tip:actions[i]!}))});
  return sections ? {ok:true,sections} : {ok:false,reason:"schema"};
}
