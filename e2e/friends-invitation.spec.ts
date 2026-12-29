import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { FRIEND_ITEMS, SELF_ITEMS } from "../packages/content/src/index";
import { scoreItems, stabilityOf, typeCodeOf } from "../packages/core/src/index";
import { addFriendResponse, createDb, createResult, getInviteForResult, upsertUserFromIdentity } from "../packages/db/src/index";
import { signSession } from "../apps/web/src/server/auth/tokens";
import { LEGAL_VERSIONS } from "../apps/web/src/lib/legal";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:4340";
const database = process.env.DATABASE_URL;
const secret = process.env.SESSION_SECRET;
test.skip(!database || !secret || new URL(database).hostname !== "127.0.0.1" || new URL(database).port !== "5445" || new URL(database).pathname !== "/friends_discovery" || process.env.AI_PROVIDER !== "none", "Only isolated unpaid friends QA database");

for (const width of [390, 1440]) {
  test("create, copy, reopen and check anonymous progress " + width, async ({ browser }) => {
    const db = createDb(database!, { maxConnections: 1 });
    const context = await browser.newContext({ baseURL: base, viewport: { width, height: 900 }, locale: "ru-RU",
      storageState: { cookies: [], origins: [{ origin: base, localStorage: [{ name: "grani-cookie-consent", value: "necessary" }] }] } });
    try {
      await mkdir("qa-friends-discovery", { recursive: true });
      const owner = await upsertUserFromIdentity(db, { provider: "vk", externalId: randomUUID(), displayName: "Тестовый профиль QA", gender: null }, { version: LEGAL_VERSIONS.consent, at: new Date() });
      if (!owner.ok) throw Error("Failed to create synthetic profile");
      const answers = Object.fromEntries(SELF_ITEMS.map(item => [item.id, 3 as const]));
      const scores = scoreItems(SELF_ITEMS, answers);
      const result = await createResult(db, { userId: owner.user.id, answers, scores, typeCode: typeCodeOf(scores), stability: stabilityOf(scores) });
      await context.addCookies([{ name: "grani_session", value: await signSession(owner.user.id, secret!), url: base, httpOnly: true, sameSite: "Lax" }]);
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
      const page = await context.newPage();
      await page.goto("/me?to=friends");
      await expect(page).toHaveURL(/#friends$/);
      const panel = page.locator("[data-friends-invitation]");
      await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
      await expect(page.locator("[data-friends-comparison]")).toHaveCount(0);
      await panel.screenshot({ path: "qa-friends-discovery/invite-before-" + width + ".png" });
      await panel.getByRole("button", { name: "Получить ссылку для друзей" }).click();
      const link = panel.getByLabel("Или только ссылка");
      await expect(link).toHaveValue(/\/f\/[A-Za-z0-9_-]+$/);
      const url = await link.inputValue();
      const message = panel.getByLabel("Готовое сообщение для чата");
      await expect(message).toHaveValue(new RegExp("20 вопросов[\\s\\S]+" + url));
      await panel.getByRole("button", { name: "Скопировать приглашение" }).click();
      await expect(panel.getByRole("status")).toContainText("Приглашение скопировано");
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(await message.inputValue());
      await panel.getByRole("button", { name: "Скопировать ссылку" }).click();
      await expect(panel.getByRole("status")).toContainText("Ссылка скопирована");
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(url);
      await panel.screenshot({ path: "qa-friends-discovery/invite-ready-" + width + ".png" });
      await page.reload();
      await expect(link).toHaveValue(url);
      const invite = await getInviteForResult(db, result.id);
      if (!invite) throw Error("Invitation did not persist");
      const friendAnswers = Object.fromEntries(FRIEND_ITEMS.map(item => [item.id, 3 as const]));
      const divergent = Object.fromEntries(FRIEND_ITEMS.map(item => [item.id,
        item.trait === "openness" ? (item.reversed ? 1 : 5) : item.trait === "stability" ? (item.reversed ? 5 : 1) : 3] as const));
      const addAnswer = (answers: Record<string, 1 | 2 | 3 | 4 | 5> = friendAnswers) => addFriendResponse(db, { inviteId: invite.id, answers, deviceHash: randomBytes(32).toString("hex") });
      await addAnswer();
      await panel.getByRole("button", { name: "Проверить новые ответы" }).click();
      await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
      await expect(page.locator("[data-friends-comparison]")).toHaveCount(0);
      await panel.screenshot({ path: "qa-friends-discovery/invite-waiting-" + width + ".png" });
      await addAnswer(divergent); await addAnswer(divergent);
      await panel.getByRole("button", { name: "Проверить новые ответы" }).click();
      const compare = page.locator("[data-friends-comparison]");
      await expect(compare).toBeVisible();
      await expect(compare.locator("[data-friend-trait]")).toHaveCount(5);
      await expect(compare.locator('[data-friend-trait="openness"]')).toContainText("Разница +33");
      await expect(compare.locator('[data-friend-trait="stability"]')).toContainText("Разница −33");
      await expect(compare.locator('[data-friend-trait="extraversion"]')).toContainText("Разница 0");
      await expect(compare.getByRole("heading", { name: "О чём можно поговорить" })).toBeVisible();
      await compare.getByText("Как читать сравнение", { exact: true }).click();
      await expect(compare.getByText(/не как статистически значимое различие/)).toBeVisible();
      await compare.screenshot({ path: "qa-friends-discovery/comparison-" + width + ".png" });
      await addAnswer();
      await panel.getByRole("button", { name: "Проверить новые ответы" }).click();
      await expect(compare.locator('[data-friend-trait="openness"]')).toContainText("Разница +25");
      await expect(panel.getByRole("heading", { name: "Пригласить ещё друзей" })).toBeVisible();
      await expect(link).toHaveValue(url);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    } finally {
      await context.close();
      await (db as unknown as { $client: { end(): Promise<void> } }).$client.end();
    }
  });
}
