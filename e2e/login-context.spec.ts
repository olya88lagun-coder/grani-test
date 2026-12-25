import { expect, test } from "@playwright/test";
import { answerSelfTest, BASE_URL } from "./helpers";

const TOKEN = "AbC123xyz_-AbC123xyz_-AB";
const title = (page: import("@playwright/test").Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

test("a plain visit to the sign-in page gets the plain intro", async ({ page }) => {
  await page.goto("/login");

  await expect(title(page, "Войди в «Грани»")).toBeVisible();
  await expect(page.getByText("Здесь можно вернуться к своему результату и продолжить знакомство с собой")).toBeVisible();
  await expect(page.getByText("Результат посчитан")).toHaveCount(0);
});

test("after a finished test the intro talks about saving the result, and only then", async ({ page }) => {
  await page.goto("/test");
  await answerSelfTest(page);

  await expect(page.getByTestId("guest-big-five-result")).toBeVisible();
  await page.getByRole("link", { name: "Сохранить результат" }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(title(page, "Сохраним твой результат")).toBeVisible();
  await expect(page.getByText("Войди, чтобы сохранить результат, поделиться карточкой для сторис, позвать друзей или купить разбор")).toBeVisible();
});

test("coming from Together gives the Together intro, for the space and for an invite alike, and sign-in returns to the first action", async ({ page }) => {
  await page.goto("/api/together/enter?next=space");
  await expect(page).toHaveURL(/\/login$/);
  await expect(title(page, "Продолжим во «Вдвоём»")).toBeVisible();
  await expect(page.getByText("Войдите через VK ID в свой аккаунт, чтобы создать пространство для двоих или принять приглашение партнёра.")).toBeVisible();

  await expect(page.getByRole("button", { name: "Продолжить к VK ID" })).toBeDisabled();
  await expect(page.getByText("После входа вы вернётесь во «Вдвоём» (18+). Для начала тест и оплата не нужны.")).toBeVisible();

  await page.goto(`/api/together/enter?next=invite&token=${TOKEN}`);
  await expect(title(page, "Продолжим во «Вдвоём»")).toBeVisible();

  await page.goto(`/api/dev/login?name=${encodeURIComponent(`Контекст ${Date.now()}`)}`);
  await expect(page).toHaveURL(new RegExp(`/together/invite/${TOKEN}$`));
});

test("Together beats a finished test when both are present, and a tampered cookie gives nothing", async ({ page, context }) => {
  await page.goto("/test");
  await answerSelfTest(page);
  await expect(page.getByTestId("guest-big-five-result")).toBeVisible();
  await page.goto("/api/together/enter?next=space");
  await expect(title(page, "Продолжим во «Вдвоём»")).toBeVisible();

  await context.clearCookies();
  await context.addCookies([{ name: "grani_together", value: "https://evil.example", url: BASE_URL }]);
  await page.goto("/login");
  await expect(title(page, "Войди в «Грани»")).toBeVisible();
});
