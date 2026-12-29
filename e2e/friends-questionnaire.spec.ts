import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { FRIEND_ITEMS, SELF_ITEMS } from "../packages/content/src/index";
import { scoreItems, stabilityOf, typeCodeOf } from "../packages/core/src/index";
import { countFriendResponses, createDb, createResult, getOrCreateInvite, upsertUserFromIdentity } from "../packages/db/src/index";
import { signSession } from "../apps/web/src/server/auth/tokens";
import { LEGAL_VERSIONS } from "../apps/web/src/lib/legal";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:4340";
const database = process.env.DATABASE_URL;
const secret = process.env.SESSION_SECRET;
test.skip(!database || !secret || new URL(database).hostname !== "127.0.0.1" || new URL(database).port !== "5445" || new URL(database).pathname !== "/friends_discovery" || process.env.AI_PROVIDER !== "none", "Only isolated unpaid friends QA database");

for (const width of [390, 1440]) {
  test("anonymous friend answers, recovery and confirmed completion " + width, async ({ browser }) => {
    const db = createDb(database!, { maxConnections: 1 });
    const context = await browser.newContext({ baseURL: base, viewport: { width, height: 900 }, locale: "ru-RU", reducedMotion: "reduce",
      storageState: { cookies: [], origins: [{ origin: base, localStorage: [{ name: "grani-cookie-consent", value: "necessary" }] }] } });
    try {
      await mkdir("qa-friends-discovery", { recursive: true });
      const owner = await upsertUserFromIdentity(db, { provider: "vk", externalId: randomUUID(), displayName: "Тестовый профиль QA", gender: null }, { version: LEGAL_VERSIONS.consent, at: new Date() });
      if (!owner.ok) throw Error("Failed to create synthetic profile");
      const selfAnswers = Object.fromEntries(SELF_ITEMS.map(item => [item.id, 3 as const]));
      const scores = scoreItems(SELF_ITEMS, selfAnswers);
      const result = await createResult(db, { userId: owner.user.id, answers: selfAnswers, scores, typeCode: typeCodeOf(scores), stability: stabilityOf(scores) });
      const invite = await getOrCreateInvite(db, result.id);
      const path = "/f/" + invite.token;
      const page = await context.newPage();
      await page.goto(path + "/done");
      await expect(page).toHaveURL(base + path);
      await expect(page.getByRole("heading", { name: "Тестовый ждёт твоего взгляда со стороны" })).toBeVisible();
      await expect(page.getByText("Совсем не про меня", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
      await expect(page.getByRole("button", { name: "Дальше" })).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.screenshot({ path: "qa-friends-discovery/questionnaire-start-" + width + ".png" });
      for (let screen = 1; screen <= 5; screen++) {
        await expect(page.getByRole("heading", { name: "Экран " + screen + " из 5" })).toBeVisible();
        const questions = page.locator("fieldset[data-item]");
        await expect(questions).toHaveCount(4);
        for (let i = 0; i < 4; i++) await questions.nth(i).getByLabel("Отчасти похоже", { exact: true }).check();
        await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(screen * 4));
        if (screen < 5) {
          await page.getByRole("button", { name: "Дальше" }).click();
          if (screen === 1) {
            await page.reload();
            await expect(page.getByRole("heading", { name: "Экран 2 из 5" })).toBeVisible();
            await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
            await page.getByRole("button", { name: "Назад" }).click();
            await expect(page.locator("fieldset[data-item] input:checked")).toHaveCount(4);
            await page.getByRole("button", { name: "Дальше" }).click();
          }
        }
      }
      const send = page.getByRole("button", { name: "Отправить анонимные ответы" });
      await expect(send).toBeEnabled();
      await send.scrollIntoViewIfNeeded();
      await page.screenshot({ path: "qa-friends-discovery/questionnaire-submit-" + width + ".png" });
      await send.click();
      await expect(page).toHaveURL(base + path + "/done", { timeout: 60000 });
      await expect(page.getByRole("heading", { name: "Спасибо за честный взгляд!" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Узнать, как меня видят →" })).toHaveAttribute("href", "/test?to=friends");
      expect(await countFriendResponses(db, invite.id)).toBe(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.screenshot({ path: "qa-friends-discovery/questionnaire-done-" + width + ".png" });
      await page.goto(path);
      await expect(page).toHaveURL(base + path + "/done");
      await expect(page.locator("[data-friends-questionnaire]")).toHaveCount(0);
      const duplicate = await page.request.post("/api" + path, { headers: { Origin: base }, data: { answers: Object.fromEntries(FRIEND_ITEMS.map(item => [item.id, 3])) } });
      expect(duplicate.status()).toBe(409);
      expect(await duplicate.json()).toMatchObject({ error: "already_answered", redirect: path + "/done" });
      expect(await countFriendResponses(db, invite.id)).toBe(1);
      await context.addCookies([{ name: "grani_session", value: await signSession(owner.user.id, secret!), url: base, httpOnly: true, sameSite: "Lax" }]);
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Это твоя ссылка" })).toBeVisible();
      await expect(page.locator("[data-friends-questionnaire]")).toHaveCount(0);
      await page.goto("/f/bad");
      await expect(page.getByRole("heading", { name: "Приглашение не найдено" })).toBeVisible();
      const buttonBounds = await page.getByRole("link", { name: "О сравнении с друзьями →" }).boundingBox();
      expect(buttonBounds?.height).toBeLessThan(85);
      await page.screenshot({ path: "qa-friends-discovery/questionnaire-invalid-" + width + ".png" });
    } finally {
      await context.close();
      await (db as unknown as { $client: { end(): Promise<void> } }).$client.end();
    }
  });
}
