import { expect, test, type Page } from "@playwright/test";

const PATH = "/temperament";
const ITEMS = 24;

// Отвечает «Точно про меня» на все вопросы, экран за экраном
async function answerAll(page: Page) {
  for (let answered = 0; answered < ITEMS; ) {
    const cards = page.locator(".question-card");
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    for (let i = 0; i < count; i++) await cards.nth(i).getByRole("radio", { name: "Точно про меня" }).check();
    answered += count;
    await page.getByRole("button", { name: answered < ITEMS ? "Дальше" : "Узнать результат" }).click();
  }
}

test("temperament test shows a result without login and keeps it after reload", async ({ page }) => {
  await page.goto(PATH);
  await expect(page.getByTestId("temperament-hero-preview")).toBeVisible();
  await answerAll(page);
  await expect(page.locator("main > header").getByRole("link", { name: "Посмотреть свой результат" })).toBeVisible();
  const result = page.getByTestId("short-result");
  await expect(result).toBeVisible();
  await expect(result.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(result.getByRole("heading", { level: 2 })).toHaveText("Смешанный темперамент");
  await expect(result.getByRole("img", { name: /Экстраверсия.*Эмоциональность/i })).toBeVisible();
  await expect(result.getByText("Ваша точка", { exact: true })).toBeVisible();
  const share = result.getByTestId("short-result-share");
  await expect(share).toBeVisible();
  await expect(share.getByRole("button", { name: "Поделиться" })).toBeVisible();
  await expect(share.getByRole("button", { name: /Скопировать ссылку|Скопировано/ })).toBeVisible();
  await expect(share.locator("textarea")).toHaveValue(/\/temperament$/);
  await expect(result.getByRole("heading", { name: "Какие типы стоит сравнить" })).toBeVisible();
  await expect(result.getByRole("link", { name: /Читать описание/ })).toHaveCount(4);
  await expect(result.getByRole("link", { name: /Пройти бесплатный Big Five/ })).toHaveAttribute("href", "/big-five-test");
  await expect(result.getByRole("link", { name: /Пройти тест на привязанность/ })).toHaveAttribute("href", "/privyazannost");
  await result.getByRole("button", { name: "Пройти заново" }).click();
  await expect(result.getByRole("group", { name: "Подтверждение повторного прохождения" })).toBeVisible();
  await result.getByRole("button", { name: "Отмена" }).click();
  await page.reload();
  await expect(page.getByTestId("short-result")).toBeVisible();
  await expect(page.getByTestId("short-result-share")).toBeVisible();
});

test("an attachment result does not show up on the temperament page", async ({ page }) => {
  await page.addInitScript(() => {
    const answers: Record<string, number> = {};
    for (let i = 1; i <= 15; i++) {
      const n = String(i).padStart(2, "0");
      answers[`an${n}`] = 3;
      answers[`av${n}`] = 3;
    }
    window.localStorage.setItem("grani:short:attachment:result", JSON.stringify({ v: 1, slug: "attachment", answers, at: "x" }));
  });
  await page.goto(PATH);
  await expect(page.locator(".question-card").first()).toBeVisible();
  await expect(page.getByTestId("short-result")).toHaveCount(0);
});

test("temperament page has one H1 and FAQ markup", async ({ page }) => {
  await page.goto(PATH);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page).toHaveTitle(/Тест на тип темперамента/);
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.some((text) => text.includes('"FAQPage"'))).toBe(true);
});

test("temperament type pages exist and unknown ones are 404", async ({ page }) => {
  const ok = await page.goto(`${PATH}/kholerik`);
  expect(ok?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Холерик");
  const missing = await page.goto(`${PATH}/nope`);
  expect(missing?.status()).toBe(404);
});

test("temperament page has no horizontal scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(PATH);
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
  const start = page.locator("main > header").getByRole("link", { name: "Пройти бесплатный тест", exact: true });
  await expect(start).toBeInViewport({ ratio: 1 });
  const contents = page.getByRole("navigation", { name: "На этой странице" });
  await contents.getByRole("link", { name: "Четыре темперамента" }).click();
  await expect(page).toHaveURL(/#temperament-types$/);
  await expect(page.getByRole("heading", { name: "Все типы подробно" })).toBeInViewport();
});

test("the site footer links to both short tests from the home page", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Тест на тип привязанности", exact: true })).toHaveAttribute("href", "/privyazannost");
  await expect(footer.getByRole("link", { name: "Тест на темперамент", exact: true })).toHaveAttribute("href", "/temperament");
});

test("temperament hero resumes a partial attempt", async ({ page }) => {
  await page.goto(PATH);
  await page.locator(".question-card").first().getByRole("radio", { name: "Точно про меня" }).check();
  await expect(page.locator("main > header").getByRole("link", { name: "Продолжить тест" })).toBeVisible();
  await page.reload();
  await expect(page.locator("main > header").getByRole("link", { name: "Продолжить тест" })).toBeVisible();
});

test("temperament guided questionnaire preserves answers, focus and progress on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  await page.locator("main > header").getByRole("link", { name: "Пройти бесплатный тест", exact: true }).click();
  const runner = page.locator('.questionnaire[data-temperament="true"]');
  const cards = runner.locator(".question-card");
  const next = runner.getByRole("button", { name: "Дальше" });
  await expect(runner.getByText("Вопросы 1–5 из 24")).toBeVisible();
  await expect(next).toBeDisabled();
  await cards.first().getByRole("radio", { name: "Точно про меня" }).check();
  await expect(cards.first()).toHaveAttribute("data-answered", "true");
  await expect(runner.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await expect(runner.getByText("Осталось: 23")).toBeVisible();
  await expect(next).toBeDisabled();
  await page.reload();
  await expect(runner.getByText("Продолжаем с сохранённого места")).toBeVisible();
  await expect(cards.first().getByRole("radio", { name: "Точно про меня" })).toBeChecked();
  for (let i = 1; i < 5; i++) await cards.nth(i).getByRole("radio", { name: "Точно про меня" }).check();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(runner.getByRole("heading", { name: "Экран 2 из 5" })).toBeFocused();
  await expect(runner.getByText("Вопросы 6–10 из 24")).toBeVisible();
  await runner.getByRole("button", { name: "Назад" }).click();
  await expect(runner.getByRole("heading", { name: "Экран 1 из 5" })).toBeFocused();
  await expect(cards.first().getByRole("radio", { name: "Точно про меня" })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
  expect(await cards.first().locator(".choice").first().evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
});

test("one borderline axis shows exactly the two adjacent temperaments on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.addInitScript(() => {
    const answers: Record<string, number> = {};
    for (let i = 1; i <= 12; i++) {
      const n = String(i).padStart(2, "0");
      answers[`em${n}`] = 3;
      answers[`ex${n}`] = i <= 7 ? 5 : 1;
    }
    window.localStorage.setItem("grani:short:temperament:result", JSON.stringify({v: 1, slug: "temperament", answers, at: "x"}));
  });
  await page.goto(PATH);
  const result = page.getByTestId("short-result");
  await expect(result.getByRole("heading", { level: 2 })).toHaveText("Смешанный темперамент");
  await expect(result.getByRole("link", { name: /Читать описание/ })).toHaveCount(2);
  await expect(result.getByRole("link", { name: /Сангвиник.*Читать описание/ })).toBeVisible();
  await expect(result.getByRole("link", { name: /Холерик.*Читать описание/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
});


test("all four temperament guides have a map, navigation, FAQ and test CTA on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const types = [["sangvinik", "Сангвиник"], ["kholerik", "Холерик"], ["flegmatik", "Флегматик"], ["melankholik", "Меланхолик"]] as const;
  for (const [slug, name] of types) {
    const response = await page.goto(`${PATH}/${slug}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(name);
    await expect(page.getByRole("img", { name: new RegExp(`${name}: экстраверсия`, "i") })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "На этой странице" });
    await expect(nav.getByRole("link", { name: "Отношения" })).toHaveAttribute("href", "#relationships");
    await expect(page.locator("#relationships h2")).toBeVisible();
    const cta = page.locator("main header").getByRole("link", { name: "Пройти бесплатный тест" });
    await expect(cta).toHaveAttribute("href", "/temperament#temperament-test");
    await expect(page.locator("#other-types li")).toHaveCount(3);
    await expect(page.locator("#type-faq details")).toHaveCount(2);
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.some((value) => value.includes('"FAQPage"'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
  }
  await page.locator("main header").getByRole("link", { name: "Пройти бесплатный тест" }).click();
  await expect(page).toHaveURL(/\/temperament#temperament-test$/);
  await expect(page.locator(".question-card").first()).toBeVisible();
});

test("a temperament guide offers return to the saved result", async ({ page }) => {
  await page.goto(PATH);
  await answerAll(page);
  await page.goto(`${PATH}/kholerik`);
  const cta = page.locator("main header").getByRole("link", { name: "Посмотреть свой результат" });
  await expect(cta).toBeVisible();
  await cta.click();
  await expect(page.getByTestId("short-result")).toBeVisible();
});
