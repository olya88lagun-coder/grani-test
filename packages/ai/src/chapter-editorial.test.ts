import { describe, expect, test } from "vitest";
import { getLibrary } from "@grani/content/data";
import { CHAPTER_KINDS, TRAITS, stabilityOf, typeCodeOf, type TraitScores } from "@grani/core";
import { generateChapterCards } from "./generate-chapter";
import { cardsStubWriter, samplePairAdvice, sampleFriendsAdvice } from "./testing";
import { buildFriendsInput, buildPairInput } from "./input";
import { compareWithFriends } from "@grani/core";
import { validateSocialAdvice } from "./social-editorial";
import { parseSections } from "./sections";

const scores=(value:number)=>Object.fromEntries(TRAITS.map(t=>[t,value])) as TraitScores;
const personal=(s:TraitScores)=>({scores:s,typeCode:typeCodeOf(s),stability:stabilityOf(s)});
describe("editorial paid reports",()=>{
 test("all four chapters retain schema, two actual levels and six unique editorial scenarios at 0/45/50/55/100",async()=>{
  for(const value of [0,45,50,55,100]){
   for(const kind of CHAPTER_KINDS){
    const result=await generateChapterCards(cardsStubWriter(),{kind,library:getLibrary(),result:personal(scores(value))});
    expect(result,kind+" "+value).not.toBeNull();
    const sections=result!.sections;
    expect(parseSections(kind,sections)).not.toBeNull();
    expect(sections.situations).toHaveLength(6);
    expect(new Set(sections.situations.map(c=>c.scene)).size).toBe(6);
    for(const card of sections.situations){expect(card.traits).toHaveLength(2);expect(card.why).toContain(value+"/100");}
    if(value>=45&&value<=55)expect(sections.summary).not.toContain("предпочтение ясной организации");
   }
  }
 });
 test("model cannot change the score interpretation; neutral pair does not become both-high",()=>{
  const input=buildPairInput(getLibrary(),scores(50),scores(50));
  if(input.kind!=="pair")throw Error("pair");
  const good=validateSocialAdvice(input,JSON.stringify(samplePairAdvice()));
  expect(good.ok).toBe(true);
  if(!good.ok||!("conflicts" in good.sections))throw Error("invalid");
  expect(good.sections.conflicts).toContain("50 и 50 из 100");
  expect(good.sections.conflicts).toContain("явный полюс не выделен");
  expect(good.sections.conflicts).not.toContain("ориентация на сотрудничество");
 });
 test("comparison includes actual friend scores without internal labels",()=>{
  const self=scores(80), other=scores(20);
  const input=buildFriendsInput(personal(self),compareWithFriends(self,[other,other,other])!);
  if(input.kind!=="friends")throw Error("friends");
  const good=validateSocialAdvice(input,JSON.stringify(sampleFriendsAdvice()));
  expect(good.ok).toBe(true);
  if(!good.ok||!("text" in good.sections))throw Error("invalid");
  expect(good.sections.text).toContain("самооценка — 80/100, средняя оценка друзей — 20/100");
  expect(good.sections.text).not.toContain("calm");
 });
});
