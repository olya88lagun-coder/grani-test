import type { Trait, TraitLevel } from "@grani/core";
import type { PersonalFacts, TraitFact } from "./input";

const OBSERVATIONS: Record<Trait, Record<TraitLevel, string>> = {
  openness: {
    low: "в ответах заметнее предпочтение знакомых подходов",
    borderline: "по ответам неясно, что ближе: знакомое или новое",
    high: "в ответах заметнее интерес к новым подходам",
  },
  conscientiousness: {
    low: "в ответах заметнее предпочтение менее жёсткой организации",
    borderline: "по ответам неясно, что ближе: порядок или свободный темп",
    high: "в ответах заметнее предпочтение порядка и организации",
  },
  extraversion: {
    low: "в ответах заметнее предпочтение менее насыщенного общения",
    borderline: "по ответам неясно, что ближе: активное общение или уединение",
    high: "в ответах заметнее интерес к активному общению",
  },
  agreeableness: {
    low: "в ответах заметнее ориентация на собственную позицию",
    borderline: "по ответам неясно, что ближе: согласие или отстаивание позиции",
    high: "в ответах заметнее ориентация на согласие и сотрудничество",
  },
  stability: {
    low: "в ответах заметнее чувствительность к напряжению",
    borderline: "по ответам неясно, насколько сильно ощущается напряжение",
    high: "в ответах заметнее менее выраженная реакция на напряжение",
  },
};

export function traitEvidence(fact: TraitFact) {
  return { ...fact, observation: OBSERVATIONS[fact.trait][fact.level] };
}

export function profileEvidence(facts: PersonalFacts) {
  return {
    allBorderline: facts.traits.every((fact) => fact.level === "borderline"),
    limits: "Это описания склонностей по ответам, не навыки, биография или прогноз. Средний балл не подтверждает ни один полюс.",
    traits: facts.traits.map(traitEvidence),
  };
}
