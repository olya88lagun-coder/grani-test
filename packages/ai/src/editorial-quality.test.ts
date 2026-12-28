import { describe, expect, test } from "vitest";
import { TRAITS, stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { personalFacts } from "./input";
import { editorialFull } from "./editorial-guidance";
import { portraitEditorial, validateEditorialPortrait } from "./portrait-editorial";
import { parseSections } from "./sections";
import { samplePortraitAdvice } from "./testing";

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
   if(facts.traits.every(f=>f.level==="borderline"))expect(portrait.headline).toContain("не выделяют");
   if(facts.traits.filter(f=>f.level!=="borderline").length===1)expect(portrait.headline).not.toContain("50/100");
  }
 });
});
