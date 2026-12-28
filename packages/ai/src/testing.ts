import { chapterSeeds, lifeSeeds, portraitSeeds } from "@grani/content";
import { CHAPTER_KINDS, type Trait } from "@grani/core";
import type { ChapterPart } from "./chapter-cards";
import type { ReportWriter } from "./generate";
import type { PersonalScores } from "./input";
import type { Prompt } from "./prompt";
import { PAIR_FALLBACK } from "./social-editorial";

export const SAMPLE_SCORES: PersonalScores = {
  scores: { openness: 30, conscientiousness: 45, extraversion: 50, agreeableness: 60, stability: 35 },
  typeCode: "--++",
  stability: "sensitive",
};

export function sampleOverview() {
  return {
    headline: "Ты щедрее к людям, чем к себе, и сильнее всего тревожишься из-за неожиданных трат",
    summary:
      "Деньги для тебя — способ заботиться о людях и держать опору под ногами. Осторожность с новым защищает от лишнего риска, а чувствительность к неожиданным тратам делает запас особенно важным. Ниже — шесть ситуаций с готовыми фразами и действиями.",
    others_see:
      "У близких стоит спросить, что они замечают в обсуждении расходов: желание уточнить сумму, время на решение или готовность помочь. Сравни их ответы со своим ощущением и попроси один конкретный пример.",
    traps: [
      { trap: "Соглашаться на просьбу сразу, а переживать потом", instead: "Попросить день на ответ и назвать сумму, которую готов отдать" },
      { trap: "Откладывать запас до «лучших времён»", instead: "Начать с суммы на одну неделю обычных расходов" },
      { trap: "Закрывать вопрос покупкой, чтобы стало спокойнее", instead: "Отложить покупку на сутки и проверить, чего на самом деле хочется" },
    ],
  };
}

// Своя формулировка совета у каждой из шести тем главы: проверка повторов не должна видеть в тестовых карточках одно и то же
const SAMPLE_ACTIONS = [
  "Перед следующей просьбой о деньгах назови вслух сумму, которую готов дать, и срок возврата.",
  "Открой заметку и выпиши три ближайших обязательных платежа, чтобы видеть запас до зарплаты.",
  "Когда захочется купить для настроения, поставь таймер на сутки и реши только после него.",
  "Найди одну альтернативу незнакомому предложению и сравни условия по двум пунктам.",
  "Раз в неделю по воскресеньям смотри на баланс карты десять минут и не больше.",
  "Перед встречей с друзьями решите, кто как платит, и закрепите это одним сообщением.",
] as const;

// Совет для каждой из пяти ситуаций «В жизни». «critique» совпадает с темой главы «Конфликты» и берёт её совет: внутри одного отчёта советы всё равно разные
const LIFE_SAMPLE_ACTIONS: Readonly<Record<string, string>> = {
  change: "Когда план сорвался, выпиши три обязательных пункта и один, который можно сдвинуть на неделю.",
  deadline: "За два дня до срока отдели то, без чего нельзя сдать, и закрой это первым, остальное запиши на потом.",
  talk: "Перед разговором запиши одну главную мысль и первую фразу и скажи её в первые полминуты встречи.",
  method: "Выбери один небольшой участок работы и попробуй чужой способ только на нём, потом сравни результат.",
};

const actionFor = (seedId: string): string | undefined => {
  for (const kind of CHAPTER_KINDS) {
    const index = chapterSeeds(kind).findIndex((seed) => seed.id === seedId);
    if (index >= 0) return SAMPLE_ACTIONS[index];
  }
  return LIFE_SAMPLE_ACTIONS[seedId];
};

export function sampleSituation(seed: { id: string; title: string }) {
  return {
    seed: seed.id,
    title: `Ситуация: ${seed.title}`,
    scene: `Например, возникает ситуация из темы «${seed.title}»: нужно быстро решить, как поступить, и вместе с решением приходит напряжение.`,
    why: "Здесь сходятся твои черты: осторожность и чуткость к людям подсказывают держаться знакомого, поэтому важно заранее знать свой ответ.",
    traits: ["agreeableness"] as Trait[],
    say: ["Мне нужно время подумать, отвечу завтра."],
    do: actionFor(seed.id) ?? `Выбери один шаг для темы «${seed.title}» и сделай его до конца недели.`,
  };
}

export function sampleLifeAdvice(seed: { id: string; title: string }) {
  const { seed: id, say, do: action } = sampleSituation(seed);
  const phrases: Record<string,string> = {
    change:"Давай уточним, что из прежнего плана остаётся в силе.",
    critique:"Можно уточнить конкретный пример замечания?",
    deadline:"Предлагаю обозначить минимальный результат к сроку.",
    talk:"Мне важно услышать твою позицию и назвать свою просьбу.",
    method:"Давай сравним оба метода на маленьком участке.",
  };
  return { seed: id, say: [phrases[id] ?? say[0]!], do: id==="critique" ? "После замечания запиши один конкретный пример и уточни, какое изменение поможет улучшить идею." : LIFE_SAMPLE_ACTIONS[id] ?? action };
}

export function sampleChapterAdvice(seed: {id:string;title:string}) {
  return {seed:seed.id,say:[`Давай обсудим один пример по теме «${seed.title}».`],do:sampleSituation(seed).do};
}
type Step = string | Error | "hang";

// Определяет часть по первой теме входа: пустой список — обзор, первая тема главы — группа A, иначе группа B
const FIRST_SEEDS: ReadonlySet<string> = new Set([...CHAPTER_KINDS.map((kind) => chapterSeeds(kind)[0]!.id), lifeSeeds()[0]!.id]);

function partOf(prompt: Prompt): ChapterPart {
  const seeds = (JSON.parse(prompt.user) as { seeds: { id: string }[] }).seeds;
  if (seeds.length === 0) return "overview";
  return FIRST_SEEDS.has(seeds[0]!.id) ? "situations_a" : "situations_b";
}

// Заглушка модели для глав-карточек: по умолчанию отвечает корректно, script задаёт цепочку ответов для части
export function cardsStubWriter(script: Partial<Record<ChapterPart, readonly Step[]>> = {}): ReportWriter & { calls: Prompt[] } {
  const calls: Prompt[] = [];
  const queues = new Map<ChapterPart, Step[]>(Object.entries(script).map(([part, steps]) => [part as ChapterPart, [...(steps as Step[])]]));
  return {
    name: "stub",
    calls,
    async complete(prompt) {
      calls.push(prompt);
      const part = partOf(prompt);
      const step = queues.get(part)?.shift();
      if (step === "hang") return new Promise<string>(() => {});
      if (step instanceof Error) throw step;
      if (typeof step === "string") return step;
      const seeds = (JSON.parse(prompt.user) as { seeds: { id: string; title: string }[] }).seeds;
      const mode = (JSON.parse(prompt.user) as { mode?: string }).mode;
      return JSON.stringify(part === "overview" ? (mode==="chapter_advice"?{traps:sampleOverview().traps}:sampleOverview()) : { situations: seeds.map(mode==="life_advice"?sampleLifeAdvice:mode==="chapter_advice"?sampleChapterAdvice:sampleSituation) });
    },
  };
}

// Корректный ответ модели для портрета: фраза и пять блоков по темам, у каждого своя мысль
export function samplePortrait() {
  const texts = [
    "Ты быстро загораешься новой идеей, а довести её до результата помогают понятные шаги. Поэтому полезно сразу записать первый маленький шаг и срок: так интерес не растворяется в планах, а превращается в действие.",
    "В разговоре тебе важны и контакт, и спокойный темп. Ты слышишь собеседника, но иногда соглашаешься быстрее, чем успеваешь понять, чего хочется самому. Короткая пауза перед ответом возвращает голос и никого не обижает.",
    "Под нагрузкой тебе нужно сначала снизить шум вокруг, а уже потом принимать решения. Помогает список из трёх дел на сегодня и одно окно без уведомлений. Когда сигналов становится меньше, возвращаются ясность и ровное настроение.",
    "Силы к тебе возвращаются там, где есть и свобода пробовать новое, и живые люди рядом. Тихий вечер без планов полезен, но если он затягивается, тянет к разговору. Договорись с собой о паре встреч в неделю и одном дне для себя.",
    "Тебе легко доверяют: ты замечаешь, что нужно другим, и помнишь про договорённости. Чтобы надёжность не превращалась в перегруз, заранее называй, сколько времени и сил можно дать, и оставляй запас на собственные дела.",
  ];
  return {
    headline: "Ты соединяешь интерес к новому с заботой о людях и порядком, и тебе важно беречь на это силы",
    blocks: portraitSeeds().map((seed, index) => ({ seed: seed.id, text: texts[index]! })),
  };
}

// Заглушка модели для портрета: по умолчанию отвечает корректно, script задаёт цепочку ответов
export function samplePortraitAdvice() {
  const actions = ["Перед стартом запиши два способа выполнить задачу и сравни, какой требует меньше усилий.", "Перед разговором запиши одну мысль и один открытый вопрос, затем дождись ответа собеседника.", "При напряжении отметь его уровень от 0 до 10 и сравни с ощущением после короткой паузы.", "В два разных дня сравни ощущения после общения и тихого занятия, отметь уровень усталости.", "Перед обещанием назови один результат и срок, затем уточни, удобно ли это другому человеку."];
  return {blocks:portraitSeeds().map((seed,i)=>({seed:seed.id,action:actions[i]!}))};
}

export function portraitStubWriter(script: readonly Step[] = []): ReportWriter & { calls: Prompt[] } {
  const calls: Prompt[] = [];
  const queue = [...script];
  return {
    name: "stub",
    calls,
    async complete(prompt) {
      calls.push(prompt);
      const step = queue.shift();
      if (step === "hang") return new Promise<string>(() => {});
      if (step instanceof Error) throw step;
      return typeof step === "string" ? step : JSON.stringify((JSON.parse(prompt.user) as {mode?:string}).mode==="portrait_advice"?samplePortraitAdvice():samplePortrait());
    },
  };
}

export const samplePairAdvice=()=>({...PAIR_FALLBACK});
export const sampleFriendsAdvice=()=>({text:"Спроси трёх друзей об одном конкретном эпизоде: что они заметили в твоём поведении и какую реакцию ожидали? Запиши их примеры отдельно, затем сравни с собственным наблюдением без оценки личности."});
