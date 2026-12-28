import { z } from "zod";
import type { Trait } from "@grani/core";
import { partSeeds, hasStopWords, schemaFailure, RULE_GENDER, RULE_FIX, type PartCheck, type SituationsPart } from "./chapter-cards";
import { repeatsAny } from "./chapter-overlap";
import { styleProblems } from "./chapter-style";
import { modelPersonalFacts, personalFacts, type PersonalScores } from "./input";
import { actionProblems } from "./full-advice";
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


// Scenario-specific examples use the first relevant scale's level. The other
// scale remains in why and the model facts, so the model can adapt the example.
const EXAMPLES: Record<string, Record<"low"|"borderline"|"high", {say:string;do:string}>> = {
  change: {
    low: {say:"Давай уточним, что из прежнего плана остаётся в силе.",do:"Выпиши два неизменных ограничения встречи и найди одну замену тому пункту, который больше не работает."},
    borderline: {say:"Что изменилось, а что обязательно оставить в силе?",do:"Раздели прежний план на две колонки: «сохранить» и «изменить». Выбери один следующий шаг с учётом нового времени."},
    high: {say:"Давай выберем один новый вариант, который укладывается в оставшееся время.",do:"Назови два новых варианта, проверь каждый по времени до встречи и выбери тот, который сохраняет главное ограничение."},
  },
  critique: {
    low: {say:"Мне нужно коротко обдумать замечание. Можно привести конкретный пример?",do:"Сделай паузу, запиши одно замечание о самой идее и попроси пример; отметь, что из этого можно исправить."},
    borderline: {say:"Можно уточнить, какая часть идеи не сработала и почему?",do:"После замечания выпиши отдельно факт и оценку. Задай один уточняющий вопрос и проверь, прояснился ли смысл критики."},
    high: {say:"Мне важно понять, какое изменение сделает предложение лучше.",do:"Попроси один пример слабого места идеи, перефразируй его своими словами и запиши одну проверяемую правку."},
  },
  deadline: {
    low: {say:"Давай зафиксируем один результат, без которого нельзя закончить к сроку.",do:"Запиши один обязательный результат и поставь таймер на 15 минут: занимайся им до сигнала, затем отметь прогресс."},
    borderline: {say:"Что должно быть готово к сроку, а что можно спокойно оставить на потом?",do:"Раздели оставшиеся пункты на обязательные и необязательные для сдачи. Выбери ближайший обязательный шаг и срок сверки."},
    high: {say:"Предлагаю завершить необходимое, а улучшения вынести в отдельный список.",do:"Вычеркни из списка одну деталь, без которой результат остаётся пригодным. Сверь оставшиеся пункты с фактическим сроком."},
  },
  talk: {
    low: {say:"Я вижу это иначе. Какую общую задачу мы хотим решить?",do:"Перед возражением назови общий интерес и один вопрос собеседнику; в конце сверяй договорённость, а не победу в споре."},
    borderline: {say:"Мне важно обсудить один спорный пункт и услышать твою позицию.",do:"Запиши одну просьбу и одну границу перед разговором. В конце перескажи договорённость и спроси, верно ли её понимаешь."},
    high: {say:"Мне хочется договориться, но ещё важно обозначить одну мою просьбу.",do:"Перед согласием назови собственную потребность и предложи один взаимоприемлемый шаг; проверь, устраивает ли он обе стороны."},
  },
  method: {
    low: {say:"Можно проверить новый способ на маленьком участке, не меняя весь подход?",do:"Выбери один обратимый участок задачи, проведи пробу нового метода и сравни время или качество с привычным способом."},
    borderline: {say:"Давай договоримся о критерии, по которому сравним оба способа.",do:"Проверь два метода на одинаковом небольшом задании, отметь время и качество каждого; выбери по заранее названному критерию."},
    high: {say:"Мне интересно попробовать твою идею. Как поймём, что новый способ лучше?",do:"Назначь короткий эксперимент с новым методом, запиши один критерий успеха и после пробы реши, стоит ли менять весь процесс."},
  },
};
const speechKey=(text:string)=>text.toLowerCase().replaceAll("ё","е").replace(/[^а-я0-9]+/gu," ").trim();
export function repeatsSpeech(phrases: readonly string[], previous: readonly string[] = []): boolean {
  const keys = new Set(previous.map(speechKey));
  for (const phrase of phrases) { const key=speechKey(phrase); if(keys.has(key))return true; keys.add(key); }
  return false;
}

const WHY: Record<string, Partial<Record<Trait, readonly string[]>>> = {
  "change": {
    "openness": [
      "При изменении плана знакомый вариант может оставаться привлекательным",
      "Здесь по ответам неясно, захочется ли сохранить знакомый вариант или найти новый",
      "Неожиданный новый вариант может привлечь внимание"
    ],
    "conscientiousness": [
      "возможность переставить шаги может быть важна",
      "неясно, насколько подробно хочется пересобрать план",
      "ясная последовательность дальнейших шагов может оказаться предпочтительной"
    ]
  },
  "critique": {
    "stability": [
      "Напряжение при замечании может ощущаться заметнее",
      "Здесь по ответам неясно, насколько напряжённым будет обсуждение",
      "Реакция на напряжение по ответам менее выражена, но отдельное замечание всё равно может задеть"
    ],
    "openness": [
      "знакомый способ может сохранять привлекательность даже при предложении изменений",
      "неясно, насколько хочется пробовать предложенную альтернативу",
      "предложение нового подхода может заинтересовать независимо от тона замечания"
    ]
  },
  "deadline": {
    "conscientiousness": [
      "При близком сроке менее жёсткий порядок действий может быть привлекательным",
      "Здесь по ответам неясно, сколько структуры будет удобно при близком сроке",
      "Чёткая последовательность оставшихся задач может привлекать"
    ],
    "stability": [
      "напряжение может ощущаться заметнее, но балл не определяет реальный запас времени",
      "неясно, насколько сильно будет ощущаться напряжение в этой ситуации",
      "менее выраженная реакция на напряжение не означает, что времени или сил достаточно"
    ]
  },
  "talk": {
    "agreeableness": [
      "В непростом разговоре собственная позиция может быть особенно важна",
      "Здесь по ответам неясно, когда предпочтительнее уступить или настоять на своём",
      "Поиск согласия может быть привлекательным даже при разных мнениях"
    ],
    "extraversion": [
      "менее интенсивный формат обсуждения может быть удобнее",
      "неясно, насколько активный обмен будет приятен именно здесь",
      "активное обсуждение может привлекать, но не гарантирует согласия"
    ]
  },
  "method": {
    "openness": [
      "Проверенный способ может оставаться привлекательным при новом предложении",
      "Здесь по ответам неясно, какой способ привлечёт больше внимания",
      "Новый способ может заинтересовать уже на этапе предложения"
    ],
    "agreeableness": [
      "собственная позиция может влиять на предпочтение варианта",
      "неясно, насколько важным окажется согласие с другим участником",
      "сотрудничество может быть важным наряду с оценкой самого способа"
    ]
  }
};
const LEVEL_INDEX = { low: 0, borderline: 1, high: 2 } as const;

export function lifeEditorial(part: LifePart, result: PersonalScores) {
  const facts = personalFacts(result);
  const evidence = profileEvidence(facts);
  return partSeeds("life", part).map((seed) => {
    const editorial = EDITORIAL[seed.id]!;
    const observations = seed.traits.map((trait) => evidence.traits.find((fact) => fact.trait === trait)!);
    const clauses = Object.entries(WHY[seed.id]!).map(([trait, phrases], index) => {
      const fact = observations.find(obs => obs.trait === trait)!;
      const clause = phrases![LEVEL_INDEX[fact.level]]!;
      // Explicitly attribute uncertainty to the answers, even if only the second scale is borderline.
      if (index === 1 && fact.level === "borderline" && observations[0]!.level !== "borderline") {
        return "по ответам " + clause;
      }
      return clause;
    });
    const why = clauses.join("; ") + ". " + observations.map(f => `${f.label} — ${f.score}/100`).join(", ") + ".";
    return { id: seed.id, title: seed.title, scene: editorial.scene, why, traits: [...seed.traits], focus: editorial.focus, example: EXAMPLES[seed.id]![observations[0]!.level] };
  });
}

export function buildLifePrompt(part: LifePart, result: PersonalScores, avoid: readonly string[] = [], avoidSay: readonly string[] = []): Prompt {
  return {
    system: [
      "Ты — редактор сервиса самопознания «Грани». Пиши по-русски, на «ты». На входе проверенные сценарии и интерпретации двух шкал каждого сценария. Их нельзя исправлять или дополнять новыми фактами.",
      "Середина шкалы не доказывает гибкость или недостаток. Балл отражает склонность, а не навык. При неопределённости предложи наблюдение или эксперимент без утверждения о характере.",
      "Для каждой темы напиши только say (1–3 готовые фразы, 10–160 знаков каждая) и do (одно конкретное выполнимое действие, 40–260 знаков). Учитывай focus и why. say — реальная реплика от первого лица или совместное предложение, произносимое собеседнику, а не совет читателю. Например «Давай уточним, что именно изменилось?» вместо «Оцени планы». Начинай каждую реплику с «Я», «Мне», «Давай», «Можно», «Предлагаю», «Как» или «Что». Не начинай с приказа читателю. Используй example (его можно оставить без изменений) и focus; укажи наблюдаемый критерий и держись именно этой сцены. При разных уровнях черт меняй способ действия. Не обещай, что есть запас времени, особенно если срок близко.",
      "Различай советы и реплики на разные темы. Здесь нужны действия непосредственно в конкретной сцене, не недельные дневники и не общая рефлексия о себе. Если avoid или avoidSay заданы, не повторяй действия и реплики из этих полей. Не предполагай наличие должности, партнёра, привычек или прошлых событий. Без диагнозов, лечения и оценки личности.",
      RULE_GENDER, RULE_FIX,
      'Верни только JSON без Markdown: {"situations":[{"seed":"id из seeds","say":["фраза"],"do":"действие"}]}. Ровно по одному объекту для каждой темы в исходном порядке. Не добавляй title, scene, why или traits.',
    ].join("\n\n"),
    user: JSON.stringify({ mode: "life_advice", facts: modelPersonalFacts(personalFacts(result)), seeds: lifeEditorial(part, result), avoid, avoidSay }),
  };
}

const AdviceSchema = z.strictObject({
  situations: z.array(SituationSchema.pick({ seed: true, say: true, do: true })).min(1).max(3),
});

export function validateLifePart(raw: string, part: LifePart, result: PersonalScores, avoid: readonly string[] = [], avoidSay: readonly string[] = []): PartCheck<SituationsPart> {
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
    return { ok: false, reason: "style", detail: "deadline_reassurance", hint: "В ситуации deadline не обещай запас времени; обозначь минимально достаточный результат." };
  }
  if (cards.some(card=>card.say.some(phrase=>!/^[«"\s]*(?:Я\s|Мне\s|Меня\s|Мой\s|Моя\s|Давай|Давайте|Можем|Можно|Как\s|Что\s|Почему\s|Какой\s|Какие\s|Спасибо|Уточним|Предлагаю|Хочу|Нам\s|Договоримся)/iu.test(phrase)))) return {ok:false,reason:"style",detail:"not_dialogue",hint:"say — произносимая собеседнику реплика: начни с Я, Мне, Давай, Можно, Предлагаю, Как или Что. Возьми начало из seed.example.say. Не давай инструкцию читателю."};
  const actions = cards.map((card) => card.do);
  const badAction=cards.find(card=>actionProblems(card.do).length);
  if(badAction) return {ok:false,reason:"style",detail:actionProblems(badAction.do).join(","),hint:"Для "+badAction.seed+" используй действие do из example: конкретный шаг и наблюдаемый результат."};
  if(repeatsSpeech(cards.flatMap(card=>card.say),avoidSay))return {ok:false,reason:"repeat",detail:"duplicate_phrase",hint:"У каждой ситуации должна быть своя реплика. Возьми say из example для каждой темы."};
  if (actions.some((action, i) => repeatsAny(action, [...avoid, ...actions.filter((_, j) => j !== i)]))) {
    return { ok: false, reason: "repeat", hint: "Дай отдельное конкретное действие для каждой ситуации, отличное от остальных и от avoid." };
  }
  const situations = cards.map((card, i) => {
    const { title, scene, why, traits } = seeds[i]!;
    return { ...card, title, scene, why, traits };
  });
  return { ok: true, value: { situations } };
}
