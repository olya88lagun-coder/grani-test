import { expect, test, type Page } from "@playwright/test";

const PATH = "/privyazannost";
const ITEMS = 30;

// Отвечает «Точно про меня» на все вопросы, экран за экраном
async function answerAll(page: Page) {
  for (let answered = 0; answered < ITEMS; ) {
    const cards = page.locator(".question-card");
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    for (let i = 0; i < count; i++) await cards.nth(i).getByRole("radio", { name: "Точно про меня" }).check();
    answered += count;
    const next = page.getByRole("button", { name: answered < ITEMS ? "Дальше" : "Узнать результат" });
    await next.click();
  }
}

test("attachment test shows a result without login and keeps answers in the browser", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(`${new URL(request.url()).pathname} ${request.postData() ?? ""}`);
  });
  await page.goto(PATH);
  await answerAll(page);

  const result = page.getByTestId("short-result");
  await expect(result).toBeVisible();
  await expect(result.getByRole("heading", { level: 2 })).toContainText("тип привязанности");
  await expect(result).toContainText("%");
  const share = result.getByTestId("short-result-share");
  await expect(share).toBeVisible();
  await expect(share.getByRole("button", { name: "Поделиться" })).toBeVisible();
  await expect(share.locator("textarea")).toHaveValue(/\/privyazannost\//);
  await expect.poll(() => posts.some((p) => p.startsWith("/api/funnel attachment_finish"))).toBe(true);
  // Кроме счётчика воронки, никаких запросов с ответами
  expect(posts.filter((p) => !p.startsWith("/api/funnel"))).toEqual([]);

  await expect(page.locator("main > header").getByRole("link", { name: "Посмотреть свой результат" })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("short-result")).toBeVisible();
  await expect(page.locator("main > header").getByRole("link", { name: "Посмотреть свой результат" })).toBeVisible();

  await page.getByRole("button", { name: "Пройти заново" }).click();
  await page.getByRole("button", { name: "Отмена", exact: true }).click();
  await expect(result).toBeVisible();
  await page.getByRole("button", { name: "Пройти заново" }).click();
  await page.getByRole("button", { name: "Начать заново", exact: true }).click();
  await expect(page.locator(".question-card").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Экран 1 из 6" })).toBeFocused();
  await expect(page.locator("main > header").getByRole("link", { name: "Пройти бесплатный тест" })).toBeVisible();
});

test("keyboard focus moves to the result heading when the result appears", async ({ page }) => {
  await page.goto(PATH);
  await answerAll(page);
  await expect(page.getByTestId("short-result").getByRole("heading", { level: 2 })).toBeFocused();
});

test("attachment test works when localStorage is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    const deny = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    Storage.prototype.getItem = deny;
    Storage.prototype.setItem = deny;
    Storage.prototype.removeItem = deny;
  });
  await page.goto(PATH);
  await answerAll(page);
  await expect(page.getByTestId("short-result")).toBeVisible();
});

test("a corrupted stored result shows the test again without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.localStorage.setItem("grani:short:attachment:result", '{"v":1,"slug":"attachment","answers":{"an01":9}}');
  });
  await page.goto(PATH);
  await expect(page.locator(".question-card").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("attachment page is indexable, has one H1, FAQ markup and server-rendered text", async ({ page, browser }) => {
  await page.goto(PATH);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page).toHaveTitle(/Тест на тип привязанности/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /index, follow/);
  await expect(page.getByTestId("attachment-hero-preview")).toContainText("Пример результата, не ваши данные");
  await expect(page.getByRole("link", { name: "Сочетания типов в паре: все десять" })).toHaveAttribute("href", `${PATH}/sochetaniya`);
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.some((text) => text.includes('"FAQPage"'))).toBe(true);

  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const raw = await noJs.newPage();
  await raw.goto(PATH);
  await expect(raw.getByRole("heading", { name: "Две оси: тревожность и избегание" })).toBeVisible();
  await expect(raw.getByText("Можно ли пройти тест на тип привязанности онлайн бесплатно?", { exact: true })).toBeVisible();
  await noJs.close();
});

test("attachment type pages exist and unknown ones are 404", async ({ page }) => {
  const ok = await page.goto(`${PATH}/nadezhnyy`);
  expect(ok?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Надёжный тип привязанности");
  await expect(page.getByRole("link", { name: "Пройти бесплатный тест" })).toHaveAttribute("href", `${PATH}#attachment-test`);
  const combinations = await page.goto(`${PATH}/sochetaniya`);
  expect(combinations?.status()).toBe(200);
  await expect(page.locator("main > header").getByRole("link", { name: "Пройти бесплатный тест" })).toHaveAttribute("href", `${PATH}#attachment-test`);
  const missing = await page.goto(`${PATH}/nope`);
  expect(missing?.status()).toBe(404);
});

test("the test and result map remain usable on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto(PATH);
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);

  const hero = page.locator("main > header");
  const art = hero.locator("img");
  await expect.poll(() => art.evaluate((image: HTMLImageElement) => image.naturalWidth > 0 && image.naturalWidth <= 800)).toBe(true);
  const start = hero.getByRole("link", { name: "Пройти бесплатный тест", exact: true });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();
  await expect(page).toHaveURL(/#attachment-test$/);
  await expect(page.locator(".question-card").first()).toBeInViewport();
  await answerAll(page);

  const result = page.getByTestId("short-result");
  await expect(result.getByRole("img", { name: /Избегание.*Тревожность/i })).toBeVisible();
  const longLabel = result.getByText("Тревожно-избегающий", { exact: true });
  await expect(longLabel).toBeVisible();
  const fontSize = await longLabel.evaluate((label) => Number.parseFloat(getComputedStyle(label).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(14);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`attachment landing preview and CTA fit at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(PATH);
    const header = page.locator("main > header");
    await expect(header.getByRole("link", { name: "Пройти бесплатный тест" })).toBeInViewport({ ratio: 1 });
    await expect(header.getByTestId("attachment-hero-preview")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
    await header.getByRole("link", { name: "Пройти бесплатный тест" }).click();
    await expect(page).toHaveURL(/#attachment-test$/);
    await expect(page.locator(".question-card").first()).toBeInViewport();
  });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 780 }]) {
  test(`attachment questionnaire resumes and stays in view at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(PATH);
    await page.locator("main > header").getByRole("link", { name: "Пройти бесплатный тест" }).click();
    const questionnaire = page.locator('[data-attachment="true"]');
    const cards = questionnaire.locator(".question-card");
    await expect(questionnaire.getByText("Осталось: 30")).toBeVisible();
    await expect(questionnaire.getByRole("button", { name: "Дальше" })).toBeDisabled();
    await expect(cards.first()).toContainText("Вопрос 1");
    for (let i = 0; i < 5; i++) await cards.nth(i).getByRole("radio", { name: "Точно про меня" }).check();
    await expect(questionnaire.getByText("Осталось: 25")).toBeVisible();
    await questionnaire.getByRole("button", { name: "Дальше" }).click();
    await expect(questionnaire.getByRole("heading", { name: "Экран 2 из 6" })).toBeFocused();
    await expect(cards.first()).toBeInViewport();
    await expect(cards.first()).toContainText("Вопрос 6");
    await cards.first().getByRole("radio", { name: "Отчасти" }).check();
    await page.reload();
    await expect(questionnaire.getByText("Продолжаем с сохранённого места")).toBeVisible();
    await expect(questionnaire.getByText("Осталось: 24")).toBeVisible();
    await expect(cards.first().getByRole("radio", { name: "Отчасти" })).toBeChecked();
    await questionnaire.getByRole("button", { name: "Назад" }).click();
    await expect(cards.first().getByRole("radio", { name: "Точно про меня" })).toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
  });
}

for (const width of [1440, 390, 320]) {
  test(`neutral attachment answers explain the boundary without changing the score at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      const answers = Object.fromEntries(["an", "av"].flatMap((axis) =>
        Array.from({ length: 15 }, (_, index) => [axis + String(index + 1).padStart(2, "0"), 3])));
      window.localStorage.setItem("grani:short:attachment:result", JSON.stringify({ v: 1, slug: "attachment", answers, at: "2026-12-26T00:00:00Z" }));
    });
    await page.goto(PATH);
    const result = page.getByTestId("short-result");
    await expect(result.getByRole("heading", { level: 2 })).toHaveText("Тревожно-избегающий тип привязанности");
    await expect(result.getByTestId("attachment-mixed-note")).toContainText("Обе шкалы близки к середине");
    await expect(result.getByText("Около середины", { exact: true })).toHaveCount(2);
    await expect(result.getByRole("img", { name: "Избегание: 50%, Тревожность: 50%" })).toBeVisible();
    await expect(result.getByRole("heading", { name: "Вопрос для себя" })).toBeVisible();
    await expect(result.getByRole("link", { name: "Подробнее о своём типе" })).toHaveAttribute("href", PATH + "/trevozhno-izbegayushchiy");
    await expect(result.getByRole("button", { name: /^Открыть личный разбор — 199/ })).toBeVisible();
    await expect(result.getByRole("button", { name: "Пройти вдвоём с партнёром" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
  });
}

test("a distinct secure attachment result does not show the boundary note", async ({ page }) => {
  await page.addInitScript(() => {
    const answers = Object.fromEntries(["an", "av"].flatMap((axis) =>
      Array.from({ length: 15 }, (_, index) => [axis + String(index + 1).padStart(2, "0"), index < 8 ? 1 : 5])));
    window.localStorage.setItem("grani:short:attachment:result", JSON.stringify({ v: 1, slug: "attachment", answers, at: "2026-12-26T00:00:00Z" }));
  });
  await page.goto(PATH);
  const result = page.getByTestId("short-result");
  await expect(result.getByRole("heading", { level: 2 })).toHaveText("Надёжный тип привязанности");
  await expect(result.getByTestId("attachment-mixed-note")).toHaveCount(0);
  await expect(result.getByText("Ниже середины", { exact: true })).toHaveCount(2);
  await expect(result.getByRole("img", { name: "Избегание: 0%, Тревожность: 0%" })).toBeVisible();
  await expect(result.getByRole("link", { name: "Подробнее о своём типе" })).toHaveAttribute("href", PATH + "/nadezhnyy");
});
