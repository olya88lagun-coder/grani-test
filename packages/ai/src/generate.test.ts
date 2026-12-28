import { getLibrary } from "@grani/content/data";
import { describe, expect, test, vi } from "vitest";
import { fallbackSections } from "./fallback";
import { generateReport, type ReportWriter } from "./generate";
import { editorialFocus } from "./editorial-guidance";
import { buildPairInput, buildPersonalInput } from "./input";

const RESULT = { scores: { openness: 80, conscientiousness: 40, extraversion: 70, agreeableness: 65, stability: 50 }, typeCode: "+-++", stability: "calm" } as const;
const INPUT = buildPersonalInput(getLibrary(), "full", RESULT);
if (INPUT.kind !== "full") throw Error("expected full");
const GOOD = JSON.stringify({tips: editorialFocus(INPUT.facts).map(f=>({trait:f.trait,action:f.experiment}))});

function writer(...answers: (string | Error | "hang")[]): ReportWriter & { complete: ReturnType<typeof vi.fn> } {
  const complete = vi.fn();
  for (const answer of answers) {
    if (answer === "hang") complete.mockImplementationOnce(() => new Promise(() => {}));
    else if (answer instanceof Error) complete.mockRejectedValueOnce(answer);
    else complete.mockResolvedValueOnce(answer);
  }
  return { name: "stub", complete };
}

describe("generateReport", () => {
  test("pair claims are rewritten before a result is accepted", async () => {
    const pair = buildPairInput(getLibrary(), RESULT.scores, RESULT.scores);
    const paragraph = ("Обсудите, что каждый считает удобным форматом разговора. Сравните два конкретных примера, не делая выводов по одному случаю. ").repeat(5);
    const good = { similar: paragraph, differences: paragraph, conflicts: paragraph, home_money: paragraph, support: paragraph };
    const bad = { ...good, home_money: "Вам обоим важен комфорт дома. " + paragraph };
    const stub = writer(JSON.stringify(bad), JSON.stringify(good));
    const log = vi.fn();
    expect(await generateReport(stub, pair, { log })).toMatchObject({ source: "ai", attempts: 2 });
    expect(log).toHaveBeenCalledWith("report attempt rejected", expect.objectContaining({ kind: "pair", reason: "claims" }));
    expect(stub.complete.mock.calls[1]![0].system).toContain("home_money");
  });
  test("uses the first valid answer of the model", async () => {
    const stub = writer(GOOD);

    const report = await generateReport(stub, INPUT);

    expect(report).toMatchObject({ source: "ai", attempts: 1 });
    expect(stub.complete.mock.calls[0]![0].system).toContain("на «ты»");
  });

  test("retries after a broken answer, an error and a timeout, then succeeds", async () => {
    const log = vi.fn();
    const stub = writer("не json", "hang", GOOD);

    const report = await generateReport(stub, INPUT, { timeoutMs: 20, log });

    expect(report).toMatchObject({ source: "ai", attempts: 3 });
    expect(log.mock.calls.map((call) => call[1].reason)).toEqual(["not_json", "timeout"]);
  });

  test("retries invalid output with targeted instructions, without repeating its text", async () => {
    const stub = writer("секретный отклонённый ответ", "{}", GOOD);
    const report = await generateReport(stub, INPUT);
    expect(report.source).toBe("ai");
    expect(stub.complete.mock.calls[1]![0].system).toContain("валидный JSON-объект");
    expect(stub.complete.mock.calls[2]![0].system).toContain("не соответствует схеме");
    expect(stub.complete.mock.calls[1]![0].system).not.toContain("секретный отклонённый ответ");
    expect(stub.complete.mock.calls[2]![0].user).toBe(stub.complete.mock.calls[0]![0].user);
  });

  test("wrong trait order gives the exact expected IDs on retry",async()=>{
    const wrong=JSON.parse(GOOD);wrong.tips.reverse();
    const stub=writer(JSON.stringify(wrong),GOOD);
    expect((await generateReport(stub,INPUT)).source).toBe("ai");
    expect(stub.complete.mock.calls[1]![0].system).toContain(editorialFocus(INPUT.facts).map(f=>f.trait).join(", "));
  });
  test("falls back to the library after three failed attempts", async () => {
    const stub = writer(new Error("503"), "{}", JSON.stringify({ portrait: "депрессия" }));

    const report = await generateReport(stub, INPUT);

    expect(report).toEqual({ sections: fallbackSections(INPUT), source: "fallback", attempts: 3 });
  });

  test("without a writer the report is built from the library right away", async () => {
    expect(await generateReport(null, INPUT)).toEqual({ sections: fallbackSections(INPUT), source: "fallback", attempts: 0 });
  });
});
