import { z } from "zod";
import { partSeeds, hasStopWords, schemaFailure, RULE_GENDER, RULE_FIX, type PartCheck, type SituationsPart } from "./chapter-cards";
import { repeatsAny } from "./chapter-overlap";
import { styleProblems } from "./chapter-style";
import { modelPersonalFacts, personalFacts, type PersonalScores } from "./input";
import { guidanceFor } from "./editorial-guidance";
import { profileEvidence } from "./profile-evidence";
import { SituationSchema } from "./sections";
import { extractJson } from "./validate";
import type { Prompt } from "./prompt";

export type LifePart = "situations_a" | "situations_b";

const EDITORIAL: Record<string, { scene: string; focus: string }> = {
  change: {
    scene: "Представь: до встречи остаётся час, а договорённость меняется. Нужно решить, что сохранить из прежнего плана, а что пересобрать.",
    focus: "Отделить неизменные ограничения от того, что допускает перестановку.",
  },
  critique: {
    scene: "Представь: в обсуждении твоей идеи звучит замечание, с которым трудно согласиться. Нужно понять, какая часть обратной связи пригодится.",
    focus: "Запросить конкретный пример и отделить замечание о работе от оценки личности.",
  },
  deadline: {
    scene: "Представь: срок близко, а в работе ещё есть незавершённые детали. Нужно выбрать, что успеть к сроку и что отложить.",
    focus: "Назвать минимально достаточный результат и убрать необязательные детали; не успокаивать себя выдуманным запасом времени.",
  },
  talk: {
    scene: "Представь: предстоит разговор на непростую тему. Важно высказать свою мысль, услышать собеседника и договориться о следующем шаге.",
    focus: "Сформулировать одну просьбу или границу и проверить, одинаково ли вы поняли договорённость.",
  },
  method: {
    scene: "Представь: при совместной задаче предлагают новый способ вместо привычного. Нужно решить, стоит ли менять подход и как проверить результат.",
    focus: "Провести небольшой обратимый эксперимент с заранее выбранным критерием сравнения.",
  },
};

export function lifeEditorial(part: LifePart, result: PersonalScores) {
  const facts = personalFacts(result);
  const evidence = profileEvidence(facts);
  return partSeeds("life", part).map((seed) => {
    const editorial = EDITORIAL[seed.id]!;
    const observations = seed.traits.map((trait) => evidence.traits.find((fact) => fact.trait === trait)!);
    const why = observations.map((fact) => `${fact.label} — ${fact.score}/100: ${fact.observation}.`).join(" ");
    return { id: seed.id, title: seed.title, scene: editorial.scene, why, traits: [...seed.traits], focus: editorial.focus, guidance: observations.map(f=>({trait:f.trait,level:f.level,experiment:guidanceFor(f).experiment,phrase:guidanceFor(f).phrase})) };
  });
}

export function buildLifePrompt(part: LifePart, result: PersonalScores, avoid: readonly string[] = []): Prompt {
  return {
    system: [
      "Ты — редактор сервиса самопознания «Грани». Пиши по-русски, на «ты». На входе проверенные сценарии и интерпретации двух шкал каждого сценария. Их нельзя исправлять или дополнять новыми фактами.",
      "Середина шкалы не доказывает гибкость или недостаток. Балл отражает склонность, а не навык. При неопределённости предложи наблюдение или эксперимент без утверждения о характере.",
      "Для каждой темы напиши только say (1–3 готовые фразы, 10–160 знаков каждая) и do (одно конкретное выполнимое действие, 40–260 знаков). Учитывай focus и why. say — реальная реплика от первого лица или совместное предложение, произносимое собеседнику, а не совет читателю. Например «Давай уточним, что именно изменилось?» вместо «Оцени планы». Свяжи do с конкретным вариантом из guidance и focus; укажи наблюдаемый критерий. При разных уровнях черт меняй способ действия. Не обещай, что есть запас времени, особенно если срок близко.",
      "Различай советы на разные темы: не повторяй один шаг. Если avoid задан, не повторяй эти действия. Не предполагай наличие должности, партнёра, привычек или прошлых событий. Без диагнозов, лечения и оценки личности.",
      RULE_GENDER, RULE_FIX,
      'Верни только JSON без Markdown: {"situations":[{"seed":"id из seeds","say":["фраза"],"do":"действие"}]}. Ровно по одному объекту для каждой темы в исходном порядке. Не добавляй title, scene, why или traits.',
    ].join("\n\n"),
    user: JSON.stringify({ mode: "life_advice", facts: modelPersonalFacts(personalFacts(result)), seeds: lifeEditorial(part, result), avoid }),
  };
}

const AdviceSchema = z.strictObject({
  situations: z.array(SituationSchema.pick({ seed: true, say: true, do: true })).min(1).max(3),
});

export function validateLifePart(raw: string, part: LifePart, result: PersonalScores, avoid: readonly string[] = []): PartCheck<SituationsPart> {
  const json = extractJson(raw);
  if (json === undefined) return { ok: false, reason: "not_json", hint: "Верни только JSON с массивом situations." };
  const parsed = AdviceSchema.safeParse(json);
  if (!parsed.success) return schemaFailure(parsed.error);
  const seeds = lifeEditorial(part, result);
  const cards = parsed.data.situations;
  if (cards.length !== seeds.length || cards.some((card, i) => card.seed !== seeds[i]!.id)) {
    return { ok: false, reason: "seeds", hint: "Верни по одному совету для каждой темы в исходном порядке." };
  }
  if (hasStopWords(parsed.data)) return { ok: false, reason: "stop_words", hint: "Убери запрещённые темы." };
  const problems = [...new Set(cards.flatMap((card) => styleProblems([...card.say, card.do], Infinity)))];
  if (problems.length) {
    return { ok: false, reason: "style", detail: problems.join(","), hint: "Убери указания на пол, утверждения о прошлом и пустые фразы. Пиши безлично или в настоящем времени." };
  }
  if (cards.some((card) => card.seed === "deadline" && [...card.say, card.do].some((text) => /(?:ещ[её] есть время|времени (?:ещ[её] )?достаточно|успею вс[её])/iu.test(text)))) {
    return { ok: false, reason: "style", hint: "В ситуации deadline не обещай запас времени; обозначь минимально достаточный результат." };
  }
  if (cards.some(card=>card.say.some(phrase=>!/^[«"\s]*(?:Я\s|Мне\s|Меня\s|Мой\s|Моя\s|Давай|Давайте|Можем|Можно|Как\s|Что\s|Почему\s|Какой\s|Какие\s|Спасибо|Уточним|Предлагаю|Хочу|Нам\s|Договоримся)/iu.test(phrase)))) return {ok:false,reason:"style",hint:"say — произносимая собеседнику реплика: начни с Я, Мне, Давай, Можно или вопроса. Не давай инструкцию читателю."};
  const actions = cards.map((card) => card.do);
  if (actions.some((action, i) => repeatsAny(action, [...avoid, ...actions.filter((_, j) => j !== i)]))) {
    return { ok: false, reason: "repeat", hint: "Дай отдельное конкретное действие для каждой ситуации, отличное от остальных и от avoid." };
  }
  const situations = cards.map((card, i) => {
    const { title, scene, why, traits } = seeds[i]!;
    return { ...card, title, scene, why, traits };
  });
  return { ok: true, value: { situations } };
}
