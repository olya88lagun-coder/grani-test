import { describe, expect, test } from "vitest";
import { TRAITS, stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { portraitSeeds } from "@grani/content";
import { portraitInsight } from "./portrait-combinations";
import { personalFacts } from "./input";
import { editorialFull } from "./editorial-guidance";
import { portraitEditorial, validateEditorialPortrait } from "./portrait-editorial";
import { parseSections } from "./sections";
import { samplePortraitAdvice } from "./testing";
import { lifeEditorial, validateLifePart, repeatsSpeech } from "./life-editorial";
import { repeatsAny } from "./chapter-overlap";
import { actionable } from "./full-advice";

describe("editorial integrity",()=>{
 test("all 243 profiles preserve the facts and portrait schema",()=>{
  for(let n=0;n<243;n++){
   const scores=Object.fromEntries(TRAITS.map((t,i)=>[t,[25,50,85][Math.floor(n/3**i)%3]!])) as TraitScores;
   const result={scores,typeCode:typeCodeOf(scores),stability:stabilityOf(scores)};
   const facts=personalFacts(result),full=editorialFull(facts),portrait=portraitEditorial(result);
   expect(parseSections("full",full),JSON.stringify(scores)).not.toBeNull();
   for(const f of facts.traits)expect(full.portrait).toContain(f.label+" — "+f.score+"/100");
   const checked=validateEditorialPortrait(JSON.stringify(samplePortraitAdvice()),result);
   expect(checked.ok,JSON.stringify(scores)).toBe(true);
   for(const seed of portraitSeeds()) {
    const block=portrait.seeds.find(s=>s.id===seed.id)!;
    for(const trait of seed.traits){
     const fact=facts.traits.find(f=>f.trait===trait)!;
     expect(block.lead).toContain(fact.label+" — "+fact.score+"/100");
    }
    expect(block.lead.length+1+135,seed.id).toBeLessThanOrEqual(350);
    expect(block.lead.length+1+65,seed.id).toBeGreaterThanOrEqual(150);
   }
   const seeded=validateEditorialPortrait(JSON.stringify({blocks:portrait.seeds.map(seed=>({seed:seed.id,action:seed.example}))}),result);
   expect(seeded.ok,JSON.stringify(scores)).toBe(true);
   const allPhrases:string[]=[];
   const fullActions=full.blind_spots.map(s=>s.tip);
   const portraitActions=portrait.seeds.map(s=>s.example);
   for(const action of portraitActions)expect(repeatsAny(action,fullActions),action).toBe(false);
   for(const part of ["situations_a","situations_b"] as const){
    const seeds=lifeEditorial(part,result);
    for(const seed of seeds)for(const trait of seed.traits){
     const fact=facts.traits.find(f=>f.trait===trait)!;
     expect(seed.why).toContain(fact.label+" — "+fact.score+"/100");
    }
    const cards=seeds.map(seed=>({seed:seed.id,say:[seed.example.say],do:seed.example.do}));
    expect(validateLifePart(JSON.stringify({situations:cards}),part,result,[],allPhrases).ok,JSON.stringify(scores)+part).toBe(true);
    for(const card of cards)expect(repeatsAny(card.do,[...fullActions,...portraitActions]),card.do).toBe(false);
    allPhrases.push(...cards.flatMap(card=>card.say));
   }
   if(facts.traits.every(f=>f.level==="borderline"))expect(portrait.headline).toContain("не выделяют");
   if(facts.traits.filter(f=>f.level!=="borderline").length===1)expect(portrait.headline).not.toContain("50/100");
  }
 });
 test("each pair interpretation changes with the second scale, not just its printed score",()=>{
  for(const seed of portraitSeeds().filter(s=>s.traits.length===2)){
   const all=new Set<string>();
   for(const first of [0,50,100])for(const second of [0,50,100]){
    const scores=Object.fromEntries(TRAITS.map(t=>[t,t===seed.traits[0]?first:t===seed.traits[1]?second:50])) as TraitScores;
    const result={scores,typeCode:typeCodeOf(scores),stability:stabilityOf(scores)};
    const facts=personalFacts(result);
    const relevant=seed.traits.map(t=>facts.traits.find(f=>f.trait===t)!);
    all.add(portraitInsight(seed.id,relevant));
    const block=portraitEditorial(result).seeds.find(s=>s.id===seed.id)!;
    expect(block.lead.length+136,seed.id).toBeLessThanOrEqual(350);
   }
   expect(all.size,seed.id).toBe(9);
  }
 });
 test("accepts an observable imperative after a situational clause, not abstract advice",()=>{
  expect(actionable("В течение недели сравни два способа начать дело и запиши, какой оказался удобнее.")).toBe(true);
  expect(actionable("Старайся больше доверять себе и развивать свои возможности.")).toBe(false);
 });
 test("duplicate dialogue is rejected across the two life groups",()=>{
  expect(repeatsSpeech(["Давай уточним задачу."],["Давай уточним задачу!"])).toBe(true);
  expect(repeatsSpeech(["Давай уточним задачу."],["Что нужно успеть к сроку?"])).toBe(false);
 });
});
