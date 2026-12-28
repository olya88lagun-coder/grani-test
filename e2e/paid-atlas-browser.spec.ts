import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedAtlasFixtures, readAtlasLiveRows, completeLiveProfile } from "./personality-atlas-fixtures";
import { extractPdfText } from "../apps/web/src/server/pair-pdf/testing";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:4340";
const out = resolve("qa-atlas");
let liveRows: {event:string;model?:string;profile?:string;kind?:string;source?:string;sections?:any}[] = [];
let fixtures: Awaited<ReturnType<typeof seedAtlasFixtures>>;
test.skip(!process.env.ATLAS_QA_DATABASE_URL || !process.env.ATLAS_QA_SESSION_SECRET, "Dedicated local atlas QA database required");
test.beforeAll(async () => {
  fixtures = await seedAtlasFixtures({ namespace: "paid-browser-" + crypto.randomUUID(), includeBorderline: true });
  await mkdir(out, { recursive: true });
  if (process.env.ATLAS_QA_REPORTS_PATH) liveRows = (await readFile(process.env.ATLAS_QA_REPORTS_PATH, "utf8")).trim().split(/\r?\n/).map(line => JSON.parse(line));
});

async function openProfile(browser: Browser, index: number, width: number): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: base,
    locale: "ru-RU",
    viewport: { width, height: width < 600 ? 844 : 900 },
    isMobile: width < 600,
    hasTouch: width < 600,
    deviceScaleFactor: 1,
    storageState: { cookies: [], origins: [{ origin: base, localStorage: [{ name: "grani-cookie-consent", value: "necessary" }] }] },
  });
  await context.addCookies([{ name: "grani_session", value: fixtures[index]!.token, url: base, httpOnly: true, sameSite: "Lax" }]);
  const page = await context.newPage();
  return { context, page };
}

const tabs = [
  ["portrait", "Портрет"],
  ["facets", "Пять граней"],
  ["life", "В жизни"],
  ["memo", "Мой итог"],
  ["spheres", "4 сферы"],
] as const;

async function checkGeometry(page: Page, label: string) {
  const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(dimensions.scrollWidth, label).toBeLessThanOrEqual(dimensions.width + 1);
}

const liveMode=Boolean(process.env.ATLAS_QA_REPORTS_PATH);
const candidateProfiles: ReadonlyArray<readonly [number,string]> = [[0,"mixed"],[4,"borderline"],[1,"opposite"],[5,"low"],[6,"high"],[7,"boundary"]];
const availableRows=readAtlasLiveRows();
const visualProfiles=candidateProfiles.filter(([,name])=>!liveMode||completeLiveProfile(availableRows,name));
if(liveMode){
  test("at least one complete actual AI profile is available for visual QA",()=>{
    console.log("Live visual coverage:",visualProfiles.map(([,name])=>name).join(", "),"; unavailable:",candidateProfiles.filter(([,name])=>!visualProfiles.some(([,available])=>available===name)).map(([,name])=>name).join(", "));
    expect(visualProfiles.length).toBeGreaterThan(0);
  });
}
for (const [index, name] of visualProfiles) {
  for (const width of [390, 1440]) {
    test(`paid atlas ${name} at ${width}px`, async ({ browser }) => {
      test.setTimeout(180_000);
      const { context, page } = await openProfile(browser, index, width);
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      try {
        await page.goto("/report/" + fixtures[index]!.resultId);
        await expect(page.locator("[data-personal-edition][data-atlas-ready]")).toBeVisible();
        await expect(page.locator("#edition-portrait")).toBeVisible();
        if (index === 4 && !process.env.ATLAS_QA_REPORTS_PATH) {
          await expect(page.locator("#edition-portrait")).toContainText("Вблизи середины");
          await expect(page.locator("#edition-portrait")).toContainText("Эмоциональная устойчивость — 50/100");
          await expect(page.locator("#edition-portrait")).not.toContainText("Ты заряжаешь людей идеями");
        }
        for (const [id, label] of tabs) {
          await page.getByRole("navigation", { name: "Разделы личного разбора" }).getByRole("link", { name: label, exact: true }).click();
          const panel = page.locator("#edition-" + id);
          await expect(panel).toBeVisible();
          if (liveRows.length && (id === "portrait" || id === "life")) {
            const row = liveRows.find(r => r.event==="report" && r.model===(process.env.ATLAS_QA_MODEL??"baseline") && r.profile===name && r.kind===id && r.source==="ai");
            expect(row, `Live AI row ${name}/${id}`).toBeTruthy();
            if (id === "portrait") {
              await expect(panel).toContainText(row!.sections.headline);
              for (const block of row!.sections.blocks) await expect(panel).toContainText(block.text);
            }
            else {
              for (const card of row!.sections.situations) {
                await expect(panel).toContainText(card.why);
                for (const phrase of card.say) await expect(panel).toContainText(phrase);
                await expect(panel).toContainText(card.do);
              }
            }
          }
          await page.evaluate(() => document.fonts.ready);
          await checkGeometry(page, `${name}/${width}/${id}`);
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: resolve(out, `${name}-${width}-${id}.png`), fullPage: true, animations: "disabled" });
        }
        if (index === visualProfiles[0]?.[0]) {
          await page.getByRole("navigation", { name: "Разделы личного разбора" }).getByRole("link", { name: "Мой итог", exact: true }).click();
          const memo = page.locator("#atlas-section-9");
          const skip = page.getByRole("link",{name:"К содержанию разбора"});
          await expect(skip).toHaveCount(1);
          expect((await skip.boundingBox())!.width).toBeLessThanOrEqual(1);
          await page.keyboard.press("Tab");
          await skip.focus();
          expect((await skip.boundingBox())!.width).toBeGreaterThan(44);
          await memo.getByRole("button",{name:"Редактировать",exact:true}).focus();
          expect((await skip.boundingBox())!.width).toBeLessThanOrEqual(1);
          await memo.getByRole("button", { name: "Редактировать", exact: true }).click();
          const note = `Проверка сохранения с экрана ${width}`;
          await page.locator("#atlas-memo-quote").fill(note);
          await memo.getByRole("button", { name: "Применить к памятке" }).click();
          const downloadPromise = page.waitForEvent("download");
          await memo.getByRole("button", { name: "Скачать памятку в PDF" }).click();
          const download = await downloadPromise;
          expect(download.suggestedFilename()).toBe("grani-personal-memo.pdf");
          const file = resolve(out, `memo-${width}.pdf`);
          await download.saveAs(file);
          const text = await extractPdfText(await readFile(file));
          expect(text).toContain(note);
          expect(text).toContain(fixtures[index]!.name.split(" · ")[0]!);
          await page.reload();
          await expect(page.locator("#edition-memo")).toBeVisible();
          await expect(page.locator(".memo-card")).toContainText(note);
        }
        expect(errors).toEqual([]);
      } finally { await context.close(); }
    });
  }
}

test("unpaid and other accounts cannot access the paid report or PDF", async ({ browser }) => {
  const { context, page } = await openProfile(browser, 2, 390);
  try {
    const unpaid = fixtures[2]!.resultId;
    await page.goto("/report/" + unpaid);
    await expect(page).toHaveURL(/\/result\//);
    expect((await page.request.get("/api/report/" + unpaid + "/atlas/pdf?revision=0")).status()).toBe(403);
    expect((await page.request.get("/api/report/" + fixtures[0]!.resultId + "/atlas/pdf?revision=0")).status()).toBe(404);
  } finally { await context.close(); }
});
