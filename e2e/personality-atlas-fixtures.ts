import {readFileSync} from "node:fs";
import {SELF_ITEMS,parseLibrary} from "../packages/content/src/index";
import {buildPersonalInput,fallbackSections,parseSections} from "../packages/ai/src/index";
import {PRODUCT_PRICES,scoreItems,stabilityOf,typeCodeOf,type Answer} from "../packages/core/src/index";
import {createDb,createResult,purchases,saveReport,upsertUserFromIdentity} from "../packages/db/src/index";
import {signSession} from "../apps/web/src/server/auth/tokens";
import {LEGAL_VERSIONS} from "../apps/web/src/lib/legal";
type LiveRow={event:string;model?:string;profile?:string;kind?:string;source?:string;scores?:unknown;sections?:unknown};
export function readAtlasLiveRows():LiveRow[]{
 const path=process.env.ATLAS_QA_REPORTS_PATH;
 return path?readFileSync(path,"utf8").trim().split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line) as LiveRow):[];
}
export function completeLiveProfile(rows:LiveRow[],profile:string):boolean{
 return (["full","portrait","life"] as const).every(kind=>rows.some(row=>row.event==="report"&&row.model===(process.env.ATLAS_QA_MODEL??"baseline")&&row.profile===profile&&row.kind===kind&&row.source==="ai"&&parseSections(kind,row.sections)!==null));
}
export async function seedAtlasFixtures(options:{namespace?:string;includeBorderline?:boolean}={}){
 const url=process.env.ATLAS_QA_DATABASE_URL,secret=process.env.ATLAS_QA_SESSION_SECRET;
 if(!url||!secret||new URL(url).hostname!=="127.0.0.1"||new URL(url).port!=="5445")throw Error("Use dedicated atlas QA database on 127.0.0.1:5445 only");
 const db=createDb(url,{maxConnections:1});const library=parseLibrary(JSON.parse(readFileSync(new URL("../packages/content/src/generated/library.json",import.meta.url),"utf8")));
 const profiles=[{name:"София · условный QA-профиль",paid:true,ready:true,scores:{openness:85,conscientiousness:90,extraversion:25,agreeableness:35,stability:65}},{name:"Другой владелец · QA",paid:true,ready:true,scores:{openness:20,conscientiousness:20,extraversion:80,agreeableness:80,stability:30}},{name:"Без покупки · QA",paid:false,ready:false,scores:{openness:85,conscientiousness:90,extraversion:25,agreeableness:35,stability:65}},{name:"Разбор готовится · QA",paid:true,ready:false,scores:{openness:85,conscientiousness:90,extraversion:25,agreeableness:35,stability:65}}];
 if(options.includeBorderline)profiles.push({name:"Пограничный профиль · QA",paid:true,ready:true,scores:{openness:50,conscientiousness:50,extraversion:50,agreeableness:50,stability:50}});
 const reportPath=process.env.ATLAS_QA_REPORTS_PATH;
 if(options.includeBorderline)profiles.push({name:"Низкие шкалы · QA",paid:true,ready:true,scores:{openness:20,conscientiousness:25,extraversion:30,agreeableness:20,stability:25}},{name:"Высокие шкалы · QA",paid:true,ready:true,scores:{openness:85,conscientiousness:90,extraversion:80,agreeableness:85,stability:90}},{name:"Граница шкал · QA",paid:true,ready:true,scores:{openness:45,conscientiousness:55,extraversion:57,agreeableness:43,stability:50}});
 const liveRows=readAtlasLiveRows();
 const fixtures=[];
 try{for(const p of profiles){const seen:Record<string,number>={};const answers=Object.fromEntries(SELF_ITEMS.map(item=>{const sum=10+Math.round(p.scores[item.trait]/2.5),index=seen[item.trait]??0;seen[item.trait]=index+1;const value=Math.floor(sum/10)+(index<sum%10?1:0);return[item.id,(item.reversed?6-value:value) as Answer]}));const scores=scoreItems(SELF_ITEMS,answers);
 if(JSON.stringify(scores)!==JSON.stringify(p.scores))throw Error("Unexpected fixture scores for "+p.name+": "+JSON.stringify(scores)+" expected "+JSON.stringify(p.scores));
 const owner=await upsertUserFromIdentity(db,{provider:"vk",externalId:(options.namespace?options.namespace+"-":"dev-")+p.name,displayName:p.name,gender:"female"},{version:LEGAL_VERSIONS.consent,at:new Date()});if(!owner.ok)throw Error("Owner failed");const result=await createResult(db,{userId:owner.user.id,answers,scores,typeCode:typeCodeOf(scores),stability:stabilityOf(scores)});
 if(p.paid)await db.insert(purchases).values({userId:owner.user.id,resultId:result.id,product:"full",amountKopecks:PRODUCT_PRICES.full,status:"succeeded",paidAt:new Date()});
 if(p.ready){
 const profile=p.name.startsWith("София")?"mixed":p.name.startsWith("Пограничный")?"borderline":p.name.startsWith("Другой")?"opposite":p.name.startsWith("Низкие")?"low":p.name.startsWith("Высокие")?"high":p.name.startsWith("Граница")?"boundary":null;
 if(reportPath&&profile&&completeLiveProfile(liveRows,profile)){
  for(const kind of ["full","portrait","life"] as const){
   const row=liveRows.find(row=>row.event==="report"&&row.model===(process.env.ATLAS_QA_MODEL??"baseline")&&row.profile===profile&&row.kind===kind&&row.source==="ai");
   if(!row||JSON.stringify(row.scores)!==JSON.stringify(scores))throw Error("Missing matching live synthetic report "+profile+"/"+kind);
   const sections=parseSections(kind,row.sections);
   if(!sections)throw Error("Invalid generated sections "+profile+"/"+kind);
   await saveReport(db,{target:{resultId:result.id},kind,sections,source:"ai"});
  }
 }else await saveReport(db,{target:{resultId:result.id},kind:"full",sections:fallbackSections(buildPersonalInput(library,"full",result)),source:"fallback"});
 }
 fixtures.push({userId:owner.user.id,resultId:result.id,token:await signSession(owner.user.id,secret),name:p.name});}
 return fixtures;}finally{await (db as unknown as {$client:{end():Promise<void>}}).$client.end();}
}
