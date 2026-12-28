import { expect, test, vi } from "vitest";
import { createYandexCompatibleWriter } from "@grani/ai";
import { createWriter, createPaidWriter } from "./ai";

test("creates the writer of the configured provider", () => {
  const fetchFn = vi.fn();

  expect(createWriter({ provider: "none" }, fetchFn)).toBeNull();
  expect(createWriter({ provider: "yandex", apiKey: "k", folderId: "f" }, fetchFn)?.name).toBe("yandexgpt");
  expect(createWriter({ provider: "gigachat", authKey: "a", scope: "s" }, fetchFn)?.name).toBe("gigachat");
});

test("paid writer is explicitly opt-in and does not change the reserve",()=>{
 const config={provider:"yandex",apiKey:"k",folderId:"f",paidModel:"deepseek"} as const;
 expect(createPaidWriter(config,vi.fn())?.name).toBe("deepseek-v4.1-flash");
 expect(createWriter(config,vi.fn())?.name).toBe("yandexgpt");
 expect(createPaidWriter({provider:"yandex",apiKey:"k",folderId:"f"},vi.fn())).toBeNull();
});

test("captures only reported token usage even on empty model text",async()=>{
 const onUsage=vi.fn(), fetchFn=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({choices:[{message:{content:"ok"}}],usage:{prompt_tokens:1200,completion_tokens:800,prompt_tokens_details:{cached_tokens:200}}}))).mockResolvedValueOnce(new Response(JSON.stringify({choices:[{message:{content:""}}],usage:{prompt_tokens:100,completion_tokens:20}}))).mockResolvedValueOnce(new Response(JSON.stringify({choices:[{message:{content:"ok"}}]})));
 const writer=createYandexCompatibleWriter({apiKey:"k",folderId:"f",model:"deepseek-v4.1-flash",fetchFn,onUsage});
 const prompt={system:"test",user:"test"},signal=new AbortController().signal;
 expect(await writer.complete(prompt,signal)).toBe("ok");
 expect(onUsage).toHaveBeenCalledWith({inputTokens:1200,outputTokens:800,cachedTokens:200});
 await expect(writer.complete(prompt,signal)).rejects.toThrow(/no text/);
 expect(onUsage).toHaveBeenLastCalledWith({inputTokens:100,outputTokens:20});
 await writer.complete(prompt,signal);
 expect(onUsage).toHaveBeenCalledTimes(2);
});
