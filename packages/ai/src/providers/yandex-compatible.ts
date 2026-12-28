import type { ReportWriter } from "../generate";
export const YANDEX_COMPATIBLE_URL = "https://ai.api.cloud.yandex.net/v1/chat/completions";
export const QA_CHALLENGER = "deepseek-v4.1-flash";
export function createYandexCompatibleWriter(p:{apiKey:string;folderId:string;model:string;fetchFn:typeof fetch}):ReportWriter {
 return {name:p.model,async complete(prompt,signal){
  const response=await p.fetchFn(YANDEX_COMPATIBLE_URL,{method:"POST",signal,headers:{authorization:"Bearer "+p.apiKey,"OpenAI-Project":p.folderId,"content-type":"application/json"},body:JSON.stringify({model:"gpt://"+p.folderId+"/"+p.model,messages:[{role:"system",content:prompt.system},{role:"user",content:prompt.user}],temperature:0.3,max_tokens:4000,stream:false})});
  if(!response.ok)throw new Error("Yandex compatible responded "+response.status);
  const body=await response.json() as {choices?:{message?:{content?:unknown}}[]};
  const text=body.choices?.[0]?.message?.content;
  if(typeof text!=="string"||!text.trim())throw new Error("Yandex compatible answer has no text");
  return text;
 }};
}
