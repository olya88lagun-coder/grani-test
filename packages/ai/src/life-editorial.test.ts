import { getLibrary } from "@grani/content/data";
import { TRAITS, stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { describe, expect, test } from "vitest";
import { buildPersonalInput, personalFacts } from "./input";
import { buildLifePrompt, lifeEditorial, validateLifePart } from "./life-editorial";
import { profileEvidence } from "./profile-evidence";
import { buildPrompt } from "./prompt";
import { SituationSchema } from "./sections";
import { sampleLifeAdvice } from "./testing";

const resultOf = (scores: TraitScores) => ({ scores, typeCode: typeCodeOf(scores), stability: stabilityOf(scores) });
const neutral = resultOf({ openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, stability: 50 });

describe("editorial evidence", () => {
  test("all 243 combinations preserve scores, relevant traits and card schema", () => {
    const levels = [25, 50, 85];
    for (const a of levels) for (const b of levels) for (const c of levels) for (const d of levels) for (const e of levels) {
      const result = resultOf({ openness: a, conscientiousness: b, extraversion: c, agreeableness: d, stability: e });
      const facts = personalFacts(result);
      const evidence = profileEvidence(facts);
      expect(evidence.traits.map((fact) => fact.score)).toEqual([a,b,c,d,e]);
      expect(evidence.allBorderline).toBe([a,b,c,d,e].every((n) => n === 50));
      for (const part of ["situations_a", "situations_b"] as const) {
        const seeds = lifeEditorial(part, result);
        const output = validateLifePart(JSON.stringify({ situations: seeds.map(sampleLifeAdvice) }), part, result);
        expect(output.ok).toBe(true);
        if (!output.ok) throw new Error(output.reason);
        for (const card of output.value.situations) {
          expect(SituationSchema.safeParse(card).success).toBe(true);
          const relevant = facts.traits.filter((fact) => card.traits.includes(fact.trait));
          for (const fact of relevant) {
            expect(card.why).toContain(`${fact.label} — ${fact.score}/100`);
            if (fact.level === "borderline") expect(card.why).toContain("по ответам неясно");
          }
          for (const trait of TRAITS.filter((trait) => !card.traits.includes(trait))) {
            expect(card.why).not.toContain(facts.traits.find((fact) => fact.trait === trait)!.label + " —");
          }
        }
      }
    }
  });

  test("full and life use explicit evidence rather than categorical library text", () => {
    const full = JSON.parse(buildPrompt(buildPersonalInput(getLibrary(), "full", neutral)).user);
    expect(full).not.toHaveProperty("blocks");
    expect(full.evidence.allBorderline).toBe(true);
    expect(full.facts).not.toHaveProperty("typeCode");
    const life = JSON.parse(buildLifePrompt("situations_a", neutral).user);
    expect(life.mode).toBe("life_advice");
    expect(life.seeds.every((seed: { why: string }) => seed.why.includes("по ответам неясно"))).toBe(true);
  });

  test("rejects invented facts and false reassurance, even when other advice is usable", () => {
    const part = "situations_a";
    const cards = lifeEditorial(part, neutral).map(sampleLifeAdvice);
    const validate = (situations: unknown[]) => validateLifePart(JSON.stringify({ situations }), part, neutral);
    expect(validate(cards).ok).toBe(true);
    expect(validate(cards.map((card,i)=>i===0?{...card,say:["Оцени, что из планов можно изменить."]}:card))).toMatchObject({ok:false,reason:"style"});
    expect(validate(cards.map((card, index) => index === 0 ? { ...card, why: "Выдумка" } : card))).toMatchObject({ ok: false, reason: "schema" });
    expect(validate(cards.map((card) => card.seed === "deadline" ? { ...card, say: ["У меня ещё есть время."] } : card))).toMatchObject({ ok: false, reason: "style" });
  });
});
