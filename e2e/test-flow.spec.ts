import { expect, test, type Page } from "@playwright/test";
import { answerSelfTest } from "./helpers";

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
  // Название шкалы есть и в карточке первого экрана, и в пояснениях ниже
  await expect(page.getByText("Эмоциональная устойчивость", { exact: true }).first()).toBeVisible();
  const temperament = page.locator(".result-temperament");
  await expect(temperament.getByRole("link", { name: "Пройти тест на темперамент" })).toHaveAttribute("href", "/temperament");
  await expect(temperament.getByRole("link").first()).toHaveAttribute("href", /\/temperament\/[^/]+$/);
  const tags = await page.locator(".result-tags").boundingBox();
  const row = await temperament.boundingBox();
  expect(row!.y).toBeGreaterThanOrEqual(tags!.y + tags!.height);

  const card = page.getByRole("img", { name: "Карточка типа «Вдохновитель»" });
  await expect(card).toBeVisible();
  const cardResponse = await page.request.get("/cards/pppp");
  expect(cardResponse.status()).toBe(200);
  expect(cardResponse.headers()["content-type"]).toBe("image/png");

  // Вошедший видит «Мой профиль» — и на главной, и в общей шапке; ссылка ведёт к его результату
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
  await expect(next).toBeDisabled();
  await expect(next).toBeInViewport();
  await expect(page.locator(".questionnaire__navigation")).toHaveCSS("position", "sticky");
  await cards.first().getByRole("radio", { name: "Отчасти" }).check();
  await expect(cards.first().locator(".questionnaire__number")).toContainText("Ответ дан");
  await expect(page.getByText("На этом экране: 1 из 5 ответов")).toBeVisible();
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
