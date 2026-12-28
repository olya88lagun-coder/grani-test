import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:4340";
const out = "qa-pair-discovery";
async function noOverflow(page: Page) {
  const dims = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
  expect(dims.scroll).toBeLessThanOrEqual(dims.width + 1);
}

for (const width of [390, 1440]) {
  test("relationship article and type route to pair landing " + width, async ({ browser }) => {
    await mkdir(out, { recursive: true });
    const context = await browser.newContext({ baseURL: base, viewport: { width, height: 900 }, locale: "ru-RU",
      storageState: { cookies: [], origins: [{ origin: base, localStorage: [{ name: "grani-cookie-consent", value: "necessary" }] }] } });
    const page = await context.newPage();
    try {
      for (const slug of ["test-sovmestimosti-dlya-dvoikh", "sovmestimost-tipov", "sovmestimost-par"]) {
        await page.goto("/articles/" + slug);
        await expect(page.locator(".article-pair-entry a")).toHaveAttribute("href", "/compatibility");
        const inline = page.locator(".article-inline-cta a");
        await expect(inline).toHaveAttribute("href", "/compatibility");
        await expect(page.locator(".test-cta a.button")).toHaveAttribute("href", "/compatibility");
        await noOverflow(page);
        await page.locator(".article-inline-cta").screenshot({ path: out + "/" + slug + "-" + width + ".png" });
      }
      await page.goto("/types/arkhitektor");
      const typeEntry = page.locator("section[aria-labelledby='type-compatibility']");
      await expect(typeEntry.getByRole("link", { name: /проверить совместимость/i })).toHaveAttribute("href", "/compatibility");
      await noOverflow(page);
      await typeEntry.screenshot({ path: out + "/type-" + width + ".png" });
      await typeEntry.getByRole("link", { name: /проверить совместимость/i }).click();
      await expect(page).toHaveURL(/\/compatibility$/);
      await expect(page.getByRole("heading", { level: 1, name: "Тест на совместимость для двоих" })).toBeVisible();
      await noOverflow(page);
      const guides = page.locator("section[aria-labelledby='pair-guides']");
      await expect(guides.getByRole("link")).toHaveCount(3);
      await guides.screenshot({ path: out + "/guides-" + width + ".png" });
      await expect(page.getByRole("link", { name: "Пройти тест бесплатно" }).first()).toHaveAttribute("href", "/test?to=pairs");
      await page.goto("/articles/temperament");
      await expect(page.locator(".article-inline-cta a")).toHaveAttribute("href", "/temperament");
      await noOverflow(page);
      await page.goto("/articles/ipip-50");
      await expect(page.locator(".article-inline-cta a")).toHaveAttribute("href", "/test");
      await noOverflow(page);
    } finally {
      await context.close();
    }
  });
}
