import type { TraitFact } from "./input";

// Deliberately narrow, deterministic editorial guard. It is not a semantic
// classifier; only explicit, high-risk assertions are rejected. No raw text
// is returned to logs or to the retry prompt.
type ClaimCode = "money_habit" | "thinking_speed" | "stress_cause" | "observer_fact" | "pair_values" | "friends_truth" | "borderline_pole" | "wrong_pole";
type ClaimRule = { code: ClaimCode; pattern: RegExp };
const RULES: readonly ClaimRule[] = [
  { code: "money_habit", pattern: /добросовестност[ьиью][^.!?;]{0,45}(?:подталкива[ею]т|заставля[ею]т|означа[ею]т|вед[её]т)[^.!?;]{0,60}(?:уч[её]т|накоплен|экономи|копить)/iu },
  { code: "money_habit", pattern: /(?:с деньгами|в деньгах)\s+тебе\s+(?:ближе|важ[а-яё]+)[^.!?;]{0,70}(?:уч[её]т|накоплен|планирован|траты|вложени)/iu },
  { code: "money_habit", pattern: /добросовестност[ьиью][^.!?;]{0,30}(?:тянет|располагает)[^.!?;]{0,35}(?:бюджет|накоплен|уч[её]т)/iu },
  { code: "thinking_speed", pattern: /(?:низк[а-яё]+\s+экстраверси[яиюей]|интроверси[яиюей])[^.!?;]{0,45}(?:располага[ею]т|заставля[ею]т|означа[ею]т|требу[ею]т)[^.!?;]{0,50}(?:сначала\s+обдум|медленн|дольше\s+дум|сначала\s+дум)/iu },
  { code: "stress_cause", pattern: /(?:твой стресс|стресс у тебя|стресс)[^.!?;]{0,35}(?:сильнее всего|главным образом|прежде всего)\s+связан[^.!?;]{0,30}\sс\s/iu },
  { code: "stress_cause", pattern: /(?:стресс\s+копится\s+там,\s+где|нагрузка\s+сильнее\s+задевает\s+в)\s/iu },
  { code: "observer_fact", pattern: /со стороны разговор с тобой выглядит так/iu },
  { code: "observer_fact", pattern: /(?:близкие|окружающие)\s+(?:видят|замечают|знают|ценят),?\s+(?:в тебе|что|над[её]жность)/iu },
  { code: "observer_fact", pattern: /(?:близкие|окружающие|друзья)\s+(?:видят|замечают|знают|ценят)[^.!?;]{0,160}(?:не повыша[а-яё]+\s+тон|договор[её]нност[ьиью]+\s+(?:помнятся|соблюдаются)|планы\s+не\s+рассыпаются|держ[а-яё]+\s+обещани)/iu },
  { code: "pair_values", pattern: /(?:вам обоим|вы оба|у вас обоих)\s+(?:важ[а-яё]+|цен[а-яё]+|нуж[а-яё]+)\s+(?:комфорт|доверие|общий бюджет|порядок|стабильность|семья|честность)/iu },
  { code: "friends_truth", pattern: /(?:друзья|оценки друзей)\s+(?:знают тебя лучше|видят тебя объективнее|точнее отражают (?:твою личность|реальность)|объективно правы)/iu },
];
const POLES = [
  ["openness", /открытост[ьиью]\s+(?:опыту|к новому|новому)/iu],
  ["conscientiousness", /добросовестност[ьиью]/iu],
  ["extraversion", /экстраверси[яиюей]/iu],
  ["agreeableness", /доброжелательност[ьиью]/iu],
  ["stability", /эмоциональн[а-яё]+\s+устойчивост[ьиью]/iu],
] as const;
const HIGH = /(?:^|\s)(?:высок[а-яё]+|выраженн[а-яё]+)\s+$/iu;
const LOW = /(?:^|\s)(?:низк[а-яё]+|сниженн[а-яё]+)\s+$/iu;
const HINTS: Record<ClaimCode, string> = {
  money_habit: "Балл не доказывает учёт расходов или накопления. Предложи сравнить способы планирования.",
  thinking_speed: "Экстраверсия не измеряет скорость мышления. Опиши выбор формата разговора, а не скорость ответа.",
  stress_cause: "Причины стресса неизвестны. Предложи наблюдение за разными нагрузками.",
  observer_fact: "Нет наблюдений близких о конкретных действиях. Предложи спросить их о примере.",
  pair_values: "Сходство баллов не устанавливает общие ценности. Предложи обсудить значение этой темы для каждого.",
  friends_truth: "Самооценка и оценки друзей — разные точки зрения, не объективная истина.",
  borderline_pole: "Средний балл не подтверждает ни один полюс. Предложи сравнить реакции.",
  wrong_pole: "Названный полюс не совпадает с входным уровнем. Сверь facts.traits.",
};

export type ClaimField = { path: string; text: string };
export type ClaimIssue = { path: string; code: ClaimCode };

export function reviewClaims(fields: readonly ClaimField[], facts: readonly TraitFact[] = []): ClaimIssue[] {
  const issues: ClaimIssue[] = [];
  for (const { path, text } of fields) {
    // Review sentences separately, do not excuse a later assertion merely
    // because an earlier sentence contained a conditional.
    for (const sentence of text.split(/[.!?;\n]+/u)) {
      for (const { code, pattern } of RULES) {
        const match = pattern.exec(sentence);
        if (!match) continue;
        const prefix = sentence.slice(0, match.index);
        // Explicit hypothetical and negated examples are not assertions.
        if (/(?:^|\s)(?:если|проверь|обсуди|обсудите|уточни|уточните|например|нельзя считать,? что|не означает,? что)\s[^.!?;]*$/iu.test(prefix)) continue;
        issues.push({ path, code });
      }
      for (const [trait, pattern] of POLES) {
        const fact = facts.find(item => item.trait === trait);
        if (!fact) continue;
        const match = pattern.exec(sentence);
        if (!match) continue;
        const prefix = sentence.slice(0, match.index);
        const pole = HIGH.test(prefix) ? "high" : LOW.test(prefix) ? "low" : undefined;
        if (!pole || pole === fact.level) continue;
        if (/(?:^|\s)(?:не|ни|если|будь то)\s[^.!?;]*$/iu.test(prefix)) continue;
        issues.push({ path, code: fact.level === "borderline" ? "borderline_pole" : "wrong_pole" });
      }
    }
  }
  return [...new Map(issues.map(issue => [`${issue.path}:${issue.code}`, issue])).values()];
}

export function claimFeedback(issues: readonly ClaimIssue[]) {
  const limited = issues.slice(0, 6);
  return {
    detail: limited.map(({ path, code }) => `${path}:${code}`).join("; "),
    hint: limited.map(({ path, code }) => `${path}: ${HINTS[code]}`).join(" "),
  };
}
