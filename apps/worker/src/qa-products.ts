import {
  buildFriendsInput, buildPairInput, buildPersonalInput,
  generateReport, parseSections,
  type PersonalScores, type ReportInput,
} from "@grani/ai";
import { getLibrary } from "@grani/content/data";
import { CHAPTER_KINDS, compareWithFriends, stabilityOf, typeCodeOf, type ChapterKind, type TraitScores } from "@grani/core";

type Case = { name: string; input: ReportInput; chapter?: { kind: ChapterKind; result: PersonalScores } };
const emit = (value: unknown) => console.log(JSON.stringify(value));
const resultOf = (scores: TraitScores): PersonalScores => ({ scores, typeCode: typeCodeOf(scores), stability: stabilityOf(scores) });
const mixed = resultOf({ openness:85, conscientiousness:90, extraversion:25, agreeableness:35, stability:65 });
const neutral = resultOf({ openness:50, conscientiousness:50, extraversion:50, agreeableness:50, stability:50 });
const opposite = resultOf({ openness:20, conscientiousness:20, extraversion:80, agreeableness:80, stability:30 });

// No queue, database, payment, customer identifiers or customer scores.
export function productCases(): Case[] {
  const library = getLibrary();
  const people = [{ name:"mixed", result:mixed }, { name:"neutral", result:neutral }];
  const chapters = people.flatMap(({name,result}) => CHAPTER_KINDS.map(kind => ({
    name, input:buildPersonalInput(library,kind,result), chapter:{kind,result},
  })));
  const pairs = [
    {name:"similar", input:buildPairInput(library,mixed.scores,mixed.scores)},
    {name:"contrasting", input:buildPairInput(library,mixed.scores,opposite.scores)},
    {name:"neutral", input:buildPairInput(library,neutral.scores,neutral.scores)},
  ];
  const friends = [
    {name:"mixed", input:buildFriendsInput(mixed,compareWithFriends(mixed.scores,[opposite.scores,neutral.scores,mixed.scores])!)},
    {name:"neutral", input:buildFriendsInput(neutral,compareWithFriends(neutral.scores,[neutral.scores,neutral.scores,neutral.scores])!)},
  ];
  return [...chapters,...pairs,...friends];
}

export async function runProducts(): Promise<boolean> {
  const cases = productCases();
  let accepted = 0;
  for (const sample of cases) {
    const generated = await generateReport(null, sample.input);
    const valid = parseSections(sample.input.kind, generated.sections) !== null;
    if (valid && generated.source === "fallback") accepted++;
    emit({event:"product_report", model:"offline", profile:sample.name, kind:sample.input.kind,
      source:generated.source, valid, calls:0, sections:generated.sections});
  }
  const success = accepted === cases.length;
  emit({event:"products_summary", model:"offline", cases:cases.length, accepted, calls:0, success});
  return success;
}
