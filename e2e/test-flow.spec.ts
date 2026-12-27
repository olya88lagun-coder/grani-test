import { expect, test, type Page } from "@playwright/test";
import { answerSelfTest } from "./helpers";
import { SELF_ITEMS } from "../packages/content/src/items";

async function answerCurrentPage(page: Page, label: string) {
  const choices = page.getByRole("radio", { name: label });
  await expect(choices).toHaveCount(5);
  for (const choice of await choices.all()) await choice.check();
}

test("passes the test, logs in and sees the saved result with a story card", async ({ page }) => {
  await page.goto("/");
  // Гость видит в шапке вход
  await expect(page.getByRole("link", { name: "Войти" })).toBeVisible();
  await page.getByRole("link", { name: "Пройти тест" }).first().click();
  await expect(page).toHaveURL(/\/test$/);

  await answerSelfTest(page);

  await expect(page).toHaveURL(/\/test$/);
  await expect(page.getByTestId("guest-big-five-result")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Вдохновитель" })).toBeVisible();
  await expect(page.locator("[data-guest-scale]")).toHaveCount(5);
  await expect(page.getByRole("heading", { name: "Пять шкал личности" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Посмотреть состав и примеры" })).toHaveAttribute("href", "/pricing#price-full");
  const example = page.locator("details summary").filter({ hasText: "Как выглядит полный разбор" });
  await example.click();
  await expect(page.getByRole("img", { name: "Пример страницы портрета личности" })).toBeVisible();
  await expect(page).toHaveURL(/\/test$/);
  await example.click();
  await page.getByRole("link", { name: "Сохранить результат" }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: "Сохраним твой результат" })).toBeVisible();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Продолжить" })).toBeDisabled();

  // Настоящий виджет Telegram на localhost не работает — вход через dev-маршрут с теми же cookie
  await page.goto(`/api/dev/login?name=e2e-${Date.now()}`);
  await expect(page).toHaveURL(/\/result\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Вдохновитель" })).toBeVisible();
  await expect(page.getByText("Чувствительность", { exact: true })).toBeVisible();
  await expect(page.getByText("Часть шкал близка к середине.", { exact: false })).toBeVisible();
  expect(await page.locator(".result-scales").evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector(".result-block--offer")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  // Название шкалы есть и в карточке первого экрана, и в пояснениях ниже
  await expect(page.getByText("Эмоциональная устойчивость", { exact: true }).first()).toBeVisible();
  const temperament = page.locator(".result-temperament");
  await expect(temperament.getByRole("link", { name: "Пройти тест на темперамент" })).toHaveAttribute("href", "/temperament");
  await expect(temperament.getByText("По Big Five темперамент однозначно не определяется.")).toBeVisible();
  await expect(temperament.getByRole("link")).toHaveCount(1);
  const tags = await page.locator(".result-tags").boundingBox();
  const row = await temperament.boundingBox();
  expect(row!.y).toBeGreaterThanOrEqual(tags!.y + tags!.height);

  const card = page.getByRole("img", { name: "Карточка типа «Вдохновитель»" });
  await expect(card).toBeVisible();
  const cardResponse = await page.request.get("/cards/pppp");
  expect(cardResponse.status()).toBe(200);
  expect(cardResponse.headers()["content-type"]).toBe("image/png");

  // Вошедший видит «Мой профиль» — и на главной, и в общей шапке; ссылка ведёт к его результату
  await page.goto("/me?to=report");
  await expect(page).toHaveURL(/\/result\/[0-9a-f-]{36}#report$/);
  const offer = page.locator("#report");
  await expect(offer.locator(".result-offer__price")).toBeInViewport();
  await expect(offer.getByRole("button", { name: "Открыть полный разбор за 299 ₽" })).toBeInViewport();
  await expect(offer.locator(".result-offer__item")).toHaveCount(4);
  await expect(offer.locator(".result-offer__locked")).toHaveCount(0);
  await offer.locator("details summary").filter({ hasText: "Как выглядит полный разбор" }).click();
  await expect(offer.getByRole("img", { name: "Пример жизненной ситуации в разборе" })).toBeVisible();
  await expect(offer.getByRole("button", { name: "Открыть полный разбор за 299 ₽" })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "Мой профиль" }).click();
  await expect(page).toHaveURL(/\/result\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: "Мой профиль" })).toBeVisible();

  await page.getByRole("button", { name: "Выйти" }).click();
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("link", { name: "Войти" })).toBeVisible();
});

test("keeps answers after a reload in the middle of the test", async ({ page }) => {
  await page.goto("/test");
  await answerCurrentPage(page, "Отчасти");
  await page.getByRole("button", { name: "Дальше" }).click();
  await answerCurrentPage(page, "Скорее про меня");
  await page.getByRole("button", { name: "Дальше" }).click();
  await expect(page.getByRole("heading", { name: "Экран 3 из 10" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Экран 3 из 10" })).toBeVisible();
  await expect(page.getByText("Ответов: 10 из 50")).toBeVisible();
  await page.getByRole("button", { name: "Назад" }).click();
  for (const choice of await page.getByRole("radio", { name: "Скорее про меня" }).all()) await expect(choice).toBeChecked();
});

test("unknown card and foreign result are not found", async ({ page }) => {
  expect((await page.request.get("/cards/xxxx")).status()).toBe(404);
  await page.goto(`/api/dev/login?name=e2e-stranger-${Date.now()}`);
  const response = await page.goto("/result/00000000-0000-0000-0000-000000000000");
  expect(response?.status()).toBe(404);
});

test("Big Five mobile navigation, numbered questions and partial draft recovery", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/test");
  const cards = page.locator(".question-card");
  const next = page.getByRole("button", { name: "Дальше" });
  await expect(cards).toHaveCount(5);
  await expect(page.getByText("Вопросы 1–5 из 50")).toBeVisible();
  await expect(cards.first().locator(".questionnaire__number")).toHaveText("Вопрос 1");
  await expect(next).toHaveCount(0);
  const jump = page.getByRole("button", { name: "К вопросу 1", exact: true });
  await expect(jump).toBeInViewport();
  await expect(jump).toBeEnabled();
  await expect(page.locator(".questionnaire__navigation")).toHaveCSS("position", "sticky");
  await cards.first().getByRole("radio", { name: "Отчасти" }).check();
  await expect(cards.first().locator(".questionnaire__number")).toContainText("Ответ дан");
  await expect(page.getByText("Экран: 1 из 5", { exact: true })).toBeVisible();
  await expect(page.getByText("Всего 1 из 50", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "К вопросу 2", exact: true }).click();
  await expect(cards.nth(1).getByRole("radio").first()).toBeFocused();
  await expect(cards.nth(1).locator("input:checked")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Экран 1 из 10" })).toBeVisible();
  await expect(page.getByText("Ответы сохранены в этом браузере")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Продолжаем с сохранённого места")).toBeVisible();
  await expect(cards.first().getByRole("radio", { name: "Отчасти" })).toBeChecked();
  await answerCurrentPage(page, "Отчасти");
  await expect(next).toBeEnabled();
  await expect(page.getByText("Можно переходить дальше")).toBeVisible();
  await next.click();
  await expect(page.getByRole("heading", { name: "Экран 2 из 10" })).toBeFocused();
  await expect(page.getByText("Вопросы 6–10 из 50")).toBeVisible();
  await page.getByRole("button", { name: "Назад" }).click();
  await expect(cards.first().getByRole("radio", { name: "Отчасти" })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const width of [320, 390, 1440]) {
  test(`guest result exposes all free scales at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const answers = Object.fromEntries(SELF_ITEMS.map(item => [item.id, 3]));
    await page.addInitScript(saved => {
      localStorage.setItem("grani:big-five:guest-result", JSON.stringify({ v: 1, answers: saved, at: "2026-12-26T00:00:00Z" }));
    }, answers);
    await page.goto("/test");
    const result = page.getByTestId("guest-big-five-result");
    await expect(result.getByRole("heading", { name: "Вдохновитель", level: 1 })).toBeVisible();
    await expect(result.getByText("Все пять шкал близки к середине.", { exact: false })).toBeVisible();
    await expect(result.getByRole("link", { name: "Посмотреть пять шкал" })).toHaveAttribute("href", "#guest-scales");
    await expect(result.locator("[data-guest-scale]")).toHaveCount(5);
    await expect(result.getByRole("img", { name: /50 из 100/ })).toHaveCount(5);
    await expect(result.getByText("Баллы от 0 до 100 отражают твои ответы", { exact: false })).toBeVisible();
    await expect(result.getByRole("link", { name: "Полный разбор — 299 ₽" })).toHaveAttribute("href", "/login?to=report");
    await expect(result.getByRole("button", { name: "Пройти заново" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("mobile navigation does not compete with the first-visit cookie banner", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.removeItem("grani-cookie-consent"));
  await page.goto("/test");
  await expect(page.getByRole("dialog", { name: "Cookie" })).toBeVisible();
  const navigation = page.locator(".questionnaire__navigation");
  await expect(navigation).toHaveCSS("position", "static");
  await page.getByRole("button", { name: "Понятно" }).click();
  await expect(navigation).toHaveCSS("position", "sticky");
});

test("report login keeps the purchase intent without starting checkout", async ({ page }) => {
  await page.goto("/login?to=report");
  await expect(page.getByRole("heading", { name: "Откроем твой полный разбор" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Продолжить" })).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Продолжить" }).click();
  await expect(page.getByRole("link", { name: "Войти через VK ID" })).toHaveAttribute("href", "/api/auth/vk/start?to=report");
});
