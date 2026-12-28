import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { seedAtlasFixtures } from "./personality-atlas-fixtures";
import { CHAPTER_KINDS, PRODUCT_PRICES } from "../packages/core/src/index";
import { parseSections } from "../packages/ai/src/index";
import { acceptPairInvite, createDb, getOrCreatePairInvite, purchases, saveReport } from "../packages/db/src/index";
import { extractPdfText } from "../apps/web/src/server/pair-pdf/testing";

type Row = { event:string; model:string; profile:string; kind:string; source:string; valid:boolean; sections:unknown };
const base=process.env.E2E_BASE_URL ?? "http://127.0.0.1:4340";
const out="qa-products-visual";
const offline=process.env.QA_PRODUCTS_OFFLINE==="1";
const model=offline?"offline":"deepseek-v4.1-flash";
const source=offline?"fallback":"ai";
type Fixture=Awaited<ReturnType<typeof seedAtlasFixtures>>[number];
const norm=(s:string)=>s.replace(/\s+/g," ").trim();
let rows:Row[], first:Fixture[], second:Fixture[], third:Fixture[];
let pairIds:Record<string,string>={};
function row(profile:string,kind:string){
  return rows.find(r=>r.event==="product_report"&&r.model===model&&r.profile===profile&&r.kind===kind&&r.source===source&&r.valid);
}
test.beforeAll(async()=>{
  const url=process.env.ATLAS_QA_DATABASE_URL;
  if(!url||new URL(url).hostname!=="127.0.0.1"||new URL(url).port!=="5445")throw Error("Dedicated isolated QA database required");
  rows=(await readFile("qa-products/products.jsonl","utf8")).trim().split(/\r?\n/).filter(Boolean).map(s=>JSON.parse(s));
  const namespace="products-"+crypto.randomUUID();
  first=await seedAtlasFixtures({namespace:namespace+"-a",includeBorderline:true});
  second=await seedAtlasFixtures({namespace:namespace+"-b",includeBorderline:true});
  third=await seedAtlasFixtures({namespace:namespace+"-c",includeBorderline:true});
  await mkdir(out,{recursive:true});
  const db=createDb(url,{maxConnections:1});
  try{
    for(const [profile,person] of [["mixed",first[0]!],["neutral",first[4]!]] as const){
      await db.insert(purchases).values({userId:person.userId,resultId:person.resultId,product:"chapters_all",amountKopecks:PRODUCT_PRICES.chapters_all,status:"succeeded",paidAt:new Date()});
      for(const kind of [...CHAPTER_KINDS,"friends"] as const){
        const r=row(profile,kind);if(!r)continue;
        const sections=parseSections(kind,r.sections);
        if(!sections)throw Error("Invalid "+profile+"/"+kind);
        await saveReport(db,{target:{resultId:person.resultId},kind,sections,source});
      }
    }
    for(const [profile,a,b] of [["contrasting",first[0]!,first[1]!],["similar",second[0]!,third[0]!],["neutral",second[4]!,third[4]!]] as const){
      const r=row(profile,"pair");if(!r)continue;
      const sections=parseSections("pair",r.sections);if(!sections)throw Error("Invalid pair "+profile);
      const invite=await getOrCreatePairInvite(db,{userId:a.userId,resultId:a.resultId});
      const accepted=await acceptPairInvite(db,{token:invite.token,partnerUserId:b.userId,partnerResultId:b.resultId,consentAt:new Date()});
      if(!accepted.ok)throw Error("Could not seed pair");
      pairIds[profile]=accepted.pairId;
      await db.insert(purchases).values({userId:a.userId,pairId:accepted.pairId,product:"pair",amountKopecks:PRODUCT_PRICES.pair,status:"succeeded",paidAt:new Date()});
      await saveReport(db,{target:{pairId:accepted.pairId},kind:"pair",sections,source});
    }
  }finally{await (db as unknown as {$client:{end():Promise<void>}}).$client.end();}
});
async function capture(page:Page,name:string){
  await page.evaluate(()=>document.fonts.ready);
  const d=await page.evaluate(()=>({w:innerWidth,sw:document.documentElement.scrollWidth}));
  expect(d.sw,name).toBeLessThanOrEqual(d.w+1);
  await page.screenshot({path:out+"/"+name+".png",fullPage:true,animations:"disabled"});
}
for(const width of [390,1440]){
  for(const profile of ["mixed","neutral"]){
    for(const kind of [...CHAPTER_KINDS,"friends"] as const){
      test(profile+" "+kind+" "+width,async({browser})=>{
        test.setTimeout(120000);
        const r=row(profile,kind);if (!r && offline) throw Error("Missing offline fixture");test.skip(!r,"Missing product fixture");
        const person=profile==="mixed"?first[0]!:first[4]!;
        const context=await browser.newContext({baseURL:base,viewport:{width,height:900},locale:"ru-RU",extraHTTPHeaders:{"x-forwarded-for":`2001:db8::${crypto.randomUUID().slice(0,4)}`},storageState:{cookies:[],origins:[{origin:base,localStorage:[{name:"grani-cookie-consent",value:"necessary"}]}]}});
        try{
          await context.addCookies([{name:"grani_session",value:person.token,url:base}]);
          const page=await context.newPage();const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
          await page.goto("/report/"+person.resultId+(kind==="friends"?"#friends-report":"#edition-chapter-"+kind.replace("chapter_","")));
          await expect(page.locator("[data-personal-edition][data-atlas-ready]")).toBeVisible();
          const sections=r!.sections as {headline?:string;text?:string};
          if(kind==="friends"){
            const detail=page.locator("#friends-report");await expect(detail).toBeVisible();
            if(!await detail.getAttribute("open")&&await detail.getAttribute("open")===null)await detail.locator("summary").click();
            await expect(detail).toContainText(norm(sections.text??"").slice(0,100));
          }else{
            const panel=page.locator("#edition-spheres");await expect(panel).toBeVisible();
            await expect(panel).toContainText(norm(sections.headline??sections.text??"").slice(0,100));
          }
          await capture(page,profile+"-"+kind+"-"+width);
          expect(errors).toEqual([]);
        }finally{await context.close();}
      });
    }
  }
  for(const profile of ["contrasting","similar","neutral"]){
    test("pair "+profile+" "+width,async({browser})=>{
      test.setTimeout(120000);
      const r=row(profile,"pair");if (!r && offline) throw Error("Missing offline fixture");test.skip(!r,"Missing product fixture");
      const person=profile==="contrasting"?first[0]!:profile==="similar"?second[0]!:second[4]!;
      const context=await browser.newContext({baseURL:base,viewport:{width,height:900},locale:"ru-RU",extraHTTPHeaders:{"x-forwarded-for":`2001:db8::${crypto.randomUUID().slice(0,4)}`},storageState:{cookies:[],origins:[{origin:base,localStorage:[{name:"grani-cookie-consent",value:"necessary"}]}]}});
      try{
        await context.addCookies([{name:"grani_session",value:person.token,url:base}]);
        const page=await context.newPage();const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
        await page.goto("/pair/"+pairIds[profile]);
        await expect(page.getByRole("heading",{name:"Инструкция друг к другу"})).toBeVisible();
        const summary=page.getByText("Подробный текстовый разбор",{exact:true});await summary.click();
        const sections=parseSections("pair",r!.sections)!;
        for(const s of Object.values(sections))if(typeof s==="string")await expect(page.locator("main")).toContainText(norm(s).slice(0,90));
        await page.evaluate(()=>document.fonts.ready);
        const fits=await page.locator(".pair-person h2").evaluateAll(headings=>headings.map(h=>({text:h.textContent,width:h.clientWidth,scroll:h.scrollWidth})));
        for(const h of fits)expect(h.scroll,h.text??"type name").toBeLessThanOrEqual(h.width+1);
        await capture(page,"pair-"+profile+"-"+width);
        const response=await page.request.get("/api/pairs/"+pairIds[profile]+"/map/pdf");
        expect(response.ok(), "PDF response HTTP "+response.status()+(response.ok()?"":": "+(await response.text()).slice(0,200))).toBe(true);
        const bytes=await response.body(), pdfText=norm(await extractPdfText(bytes));
        expect(pdfText).toContain("Карта вашей пары");
        expect(pdfText).not.toContain("Дополнительный текстовый разбор ещё готовится");
        for(const s of Object.values(sections))if(typeof s==="string")expect(pdfText).toContain(norm(s).slice(0,40));
        await writeFile(out+"/pair-"+profile+"-"+width+".pdf",bytes);
        expect(errors).toEqual([]);
      }finally{await context.close();}
    });
  }
}
