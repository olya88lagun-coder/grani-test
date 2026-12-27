import { SELF_ITEMS, TRAIT_LABELS, typeCodeToDir } from "@grani/content";
import {
  isBorderline,
  scoreItems,
  TRAITS,
  typeName,
  traitLevel,
  typeCodeOf,
  type Answers,
  type Trait,
  type TraitLevel,
  type TypeCode,
} from "@grani/core";

// Гостевой результат Big Five живёт в браузере до входа: ответы уже ушли в pending-cookie
export const GUEST_BIG_FIVE_RESULT_VERSION = 1;
export const GUEST_BIG_FIVE_RESULT_KEY = "grani:big-five:guest-result";

export type GuestBigFiveScale = {
  trait: Trait;
  label: string;
  score: number;
  borderline: boolean;
};

export type GuestBigFiveView = {
  typeCode: TypeCode;
  dir: string;
  name: string;
  scales: readonly GuestBigFiveScale[];
};

type StoredGuestResult = {
  v: typeof GUEST_BIG_FIVE_RESULT_VERSION;
  answers: Answers;
  at: string;
};

function isAnswer(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function parseGuestBigFiveAnswers(raw: unknown): Answers | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  if (entries.length !== SELF_ITEMS.length) return null;
  const ids = new Set(SELF_ITEMS.map((item) => item.id));
  for (const [id, value] of entries) if (!ids.has(id) || !isAnswer(value)) return null;
  return Object.fromEntries(entries) as Answers;
}

export function guestBigFiveView(answers: Answers): GuestBigFiveView {
  const scores = scoreItems(SELF_ITEMS, answers);
  const typeCode = typeCodeOf(scores);
  return {
    typeCode,
    dir: typeCodeToDir(typeCode),
    name: typeName(typeCode, null),
    scales: TRAITS.map((trait) => {
      const score = scores[trait];
      return { trait, label: TRAIT_LABELS[trait], score, borderline: isBorderline(score) };
    }),
  };
}

export function serializeGuestBigFiveResult(answers: Answers, at: Date): string {
  const stored: StoredGuestResult = { v: GUEST_BIG_FIVE_RESULT_VERSION, answers, at: at.toISOString() };
  return JSON.stringify(stored);
}

// Любая порча или неполная анкета — null: страница снова покажет тест
export function parseStoredGuestBigFiveResult(raw: string | null): GuestBigFiveView | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { v, answers } = parsed as Partial<StoredGuestResult>;
    if (v !== GUEST_BIG_FIVE_RESULT_VERSION) return null;
    const valid = parseGuestBigFiveAnswers(answers);
    return valid ? guestBigFiveView(valid) : null;
  } catch {
    return null;
  }
}

type ScaleGuide = { low: string; high: string; readings: Readonly<Record<TraitLevel, string>> };

// Короткие пояснения для бесплатного результата. Полюса нейтральны: балл не является оценкой человека.
const SCALE_GUIDES: Readonly<Record<Trait, ScaleGuide>> = {
  openness: { low: "Привычное", high: "Новое", readings: {
    low: "Тебе может быть ближе проверенный опыт и конкретные решения.",
    borderline: "В ответах сочетаются интерес к новому и опора на знакомое.",
    high: "Тебя могут привлекать новые идеи, впечатления и эксперименты.",
  } },
  conscientiousness: { low: "Гибкость", high: "Структура", readings: {
    low: "Тебе может быть удобнее действовать гибко, по обстоятельствам.",
    borderline: "В ответах сочетаются планирование и готовность менять планы.",
    high: "Тебе могут быть важны порядок, подготовка и выполнение планов.",
  } },
  extraversion: { low: "Уединение", high: "Общение", readings: {
    low: "Тебе может быть комфортнее восстанавливать силы наедине или в узком кругу.",
    borderline: "В ответах есть и потребность в общении, и время наедине с собой.",
    high: "Тебе могут быть ближе активное общение и совместные занятия.",
  } },
  agreeableness: { low: "Прямота", high: "Согласие", readings: {
    low: "Тебе может быть проще прямо выражать несогласие и отстаивать своё мнение.",
    borderline: "В ответах сочетаются внимание к другим и защита своих интересов.",
    high: "Тебе может быть важно учитывать чувства других и искать согласие.",
  } },
  stability: { low: "Чувствительность", high: "Устойчивость", readings: {
    low: "Ты можешь сильнее реагировать на напряжение и перемены.",
    borderline: "В ответах есть как спокойные реакции, так и чувствительность к стрессу.",
    high: "Тебе может быть легче сохранять спокойствие в напряжённых ситуациях.",
  } },
};

export function guestScaleReading(scale: GuestBigFiveScale): { low: string; high: string; text: string } {
  const guide = SCALE_GUIDES[scale.trait];
  return { low: guide.low, high: guide.high, text: guide.readings[traitLevel(scale.score)] };
}


// The type is a convenient label; when scores sit close to the midpoint, describe the actual profile instead.
export function profileReading(scales: readonly GuestBigFiveScale[]): { notice: string | null; lead: string | null } {
  const middle = scales.filter(scale => scale.borderline);
  const typeNearMiddle = middle.some(scale => scale.trait !== "stability");
  if (!typeNearMiddle) return { notice: null, lead: null };
  const notice = middle.length === scales.length
    ? "Все пять шкал близки к середине. Тип — ориентир, а не ярлык: результат не показывает явно выраженного полюса."
    : "Часть шкал близка к середине. Тип — ориентир, а не ярлык: у тебя могут сочетаться черты соседних типов.";
  const pronounced = scales.filter(scale => !scale.borderline)
    .sort((a, b) => Math.abs(b.score - 50) - Math.abs(a.score - 50)).slice(0, 2);
  const lead = pronounced.length
    ? pronounced.map(scale => guestScaleReading(scale).text).join(" ")
    : "В ответах сочетаются разные стороны каждой черты. Посмотри на пять шкал и пояснения ниже — они точнее описывают профиль, чем одно название типа.";
  return { notice, lead };
}
