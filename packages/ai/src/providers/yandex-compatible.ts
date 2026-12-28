import type { ReportWriter } from "../generate";
export const YANDEX_COMPATIBLE_URL = "https://ai.api.cloud.yandex.net/v1/chat/completions";
export const QA_CHALLENGER = "deepseek-v4.1-flash";
export type TokenUsage = {inputTokens:number;outputTokens:number;cachedTokens?:number};
export function createYandexCompatibleWriter(p:{apiKey:string;folderId:string;model:string;fetchFn:typeof fetch;onUsage?:(usage:TokenUsage)=>void}):ReportWriter {
 return {name:p.model,async complete(prompt,signal){
  const response=await p.fetchFn(YANDEX_COMPATIBLE_URL,{method:"POST",signal,headers:{authorization:"Bearer "+p.apiKey,"OpenAI-Project":p.folderId,"content-type":"application/json"},body:JSON.stringify({model:"gpt://"+p.folderId+"/"+p.model,messages:[{role:"system",content:prompt.system},{role:"user",content:prompt.user}],temperature:0.3,max_tokens:4000,stream:false,...(p.model===QA_CHALLENGER?{reasoning_effort:"low"}:{})})});
  if(!response.ok)throw new Error("Yandex compatible responded "+response.status);
  const body=await response.json() as {choices?:{message?:{content?:unknown};finish_reason?:string}[];usage?:{prompt_tokens?:number;completion_tokens?:number;prompt_tokens_details?:{cached_tokens?:number}}};
  const input=body.usage?.prompt_tokens, output=body.usage?.completion_tokens, cached=body.usage?.prompt_tokens_details?.cached_tokens;
  if(typeof input==="number"&&Number.isInteger(input)&&input>=0&&typeof output==="number"&&Number.isInteger(output)&&output>=0) p.onUsage?.({inputTokens:input,outputTokens:output,...(typeof cached==="number"&&Number.isInteger(cached)&&cached>=0&&cached<=input?{cachedTokens:cached}:{})});
  const choice=body.choices?.[0];
  if(choice?.finish_reason==="length")throw new Error("Yandex compatible output truncated");
  const text=choice?.message?.content;
  if(typeof text!=="string"||!text.trim())throw new Error("Yandex compatible answer has no text");
  return text;
 }};
}
