import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:4340";
const out = "qa-friends-discovery";
for (const width of [390, 1440]) {
  test("friends discovery and login intent " + width, async ({ browser }) => {
    await mkdir(out, { recursive: true });
    const context = await browser.newContext({ baseURL: base, viewport: { width, height: 900 }, locale: "ru-RU",
      storageState: { cookies: [], origins: [{ origin: base, localStorage: [{ name: "grani-cookie-consent", value: "necessary" }] }] } });
    const page = await context.newPage();
    try {
      await page.goto("/articles/kak-menya-vidyat");
      await expect(page.locator(".article-pair-entry a")).toHaveAttribute("href", "/friends");
      await expect(page.locator(".article-inline-cta a")).toHaveAttribute("href", "/friends");
      await expect(page.locator(".test-cta a.button")).toHaveAttribute("href", "/friends");
      await page.locator(".article-pair-entry a").click();
      await expect(page).toHaveURL(/\/friends$/);
      await expect(page.getByRole("heading", { name: "Как меня видят друзья?", level: 1 })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(239, 233, 218)");
      await expect(page.getByRole("heading", { name: "Что заметно со стороны" })).toHaveCSS("color", "rgb(239, 233, 218)");
      await expect(page.getByRole("link", { name: "Уже прошли — позвать друзей" }).first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const dims = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
      expect(dims.scroll).toBeLessThanOrEqual(dims.width + 1);
      await page.screenshot({ path: out + "/landing-" + width + ".png", fullPage: true });
      await page.getByRole("link", { name: "Уже прошли — позвать друзей" }).first().click();
      await expect(page).toHaveURL(/\/login\?to=friends/);
      await expect(page.getByRole("heading", { name: "Позовём друзей" })).toBeVisible();
      await page.goto("/tests");
      await expect(page.getByRole("link", { name: "Узнать, как меня видят" })).toHaveAttribute("href", "/friends");
      await page.goto("/friends");
      await page.getByRole("link", { name: "Начать бесплатный тест" }).first().click();
      await expect(page).toHaveURL(/\/test\?to=friends$/);
      await expect(page.getByRole("heading", { name: "Как меня видят друзья · твой профиль" })).toBeVisible();
    } finally { await context.close(); }
  });
}
