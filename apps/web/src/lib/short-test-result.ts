import { isShortTestComplete, scoreShortTest, type Answers, type ShortTestScore } from "@grani/core";
import type { ShortTestAxisInfo, ShortTestDefinition, ShortTestType } from "@grani/content/short-tests";

// Результат короткого теста живёт только в браузере: на сервер ответы не уходят
export const SHORT_RESULT_VERSION = 1;

export type StoredShortResult = { v: typeof SHORT_RESULT_VERSION; slug: string; answers: Answers; at: string };

export function shortResultStorageKey(slug: string): string {
  return `grani:short:${slug}:result`;
}

export function shortProgressStorageKey(slug: string): string {
  return `grani:short:${slug}:progress`;
}

export function serializeShortResult(slug: string, answers: Answers, at: Date): string {
  const stored: StoredShortResult = { v: SHORT_RESULT_VERSION, slug, answers, at: at.toISOString() };
  return JSON.stringify(stored);
}

// Любая порча, чужая версия или чужой тест — null: страница просто покажет тест заново
export function parseStoredShortResult(raw: string | null, test: ShortTestDefinition): ShortTestScore | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { v, slug, answers } = parsed as Partial<StoredShortResult>;
    if (v !== SHORT_RESULT_VERSION || slug !== test.slug) return null;
    if (typeof answers !== "object" || answers === null || Array.isArray(answers)) return null;
    if (!isShortTestComplete(test.scoring, answers)) return null;
    return scoreShortTest(test.scoring, answers);
  } catch {
    return null;
  }
}

// Сами ответы сохранённого результата — для отправки на сервер, когда человек открывает платный разбор
export function parseStoredShortAnswers(raw: string | null, test: ShortTestDefinition): Answers | null {
  if (!parseStoredShortResult(raw, test)) return null;
  return (JSON.parse(raw!) as StoredShortResult).answers;
}

export type ShortResultAxis = { info: ShortTestAxisInfo; value: number; mixed: boolean; text: string };
export type ShortResultView = { type: ShortTestType; axes: ShortResultAxis[] };

export function shortResultView(test: ShortTestDefinition, score: ShortTestScore): ShortResultView {
  const type = test.types.find((t) => t.key === score.typeKey);
  if (!type) throw new Error(`Unknown type ${score.typeKey} for test ${test.slug}`);
  const axes = test.axes.map((info) => {
    const value = score.axes[info.key] ?? 0;
    const mixed = score.mixedAxes.includes(info.key);
    const text = mixed ? info.mixed : value >= test.scoring.threshold ? info.high : info.low;
    return { info, value, mixed, text };
  });
  return { type, axes };
}

// Подписи квадрантов карты: [низкое x, низкое y], [высокое x, низкое y], [низкое x, высокое y], [высокое x, высокое y]
export function quadrantLabels(test: ShortTestDefinition, xKey: string, yKey: string): [string, string, string, string] {
  const name = (x: "low" | "high", y: "low" | "high") => {
    const rule = test.scoring.types.find((r) => r.when[xKey] === x && r.when[yKey] === y);
    const type = test.types.find((t) => t.key === rule?.key);
    return type ? type.name.split(" ")[0]! : "";
  };
  return [name("low", "low"), name("high", "low"), name("low", "high"), name("high", "high")];
}

// Для результата темперамента пограничную ось нельзя считать однозначным полюсом.
// Возвращаем все подходящие квадранты, не изменяя тип и баллы в сохранённом результате.
export function temperamentCandidates(test: ShortTestDefinition, view: ShortResultView): ShortTestType[] {
  if (test.slug !== "temperament") return [view.type];
  return test.types.filter((type) => {
    const rule = test.scoring.types.find((candidate) => candidate.key === type.key);
    return Boolean(rule && view.axes.every((axis) => axis.mixed || rule.when[axis.info.key] === (axis.value >= test.scoring.threshold ? "high" : "low")));
  });
}
