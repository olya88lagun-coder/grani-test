import { expect, test } from "@playwright/test";
import { answerSelfTest } from "./helpers";

test("guest Big Five result records one view with a consented SDK", async ({ context, page }) => {
  const goals: string[] = [];
  await context.exposeBinding("auditGoal", (_source, goal: string) => goals.push(goal));
  await context.route("https://mc.yandex.ru/**", route => route.request().url().endsWith("/metrika/tag.js")
    ? route.fulfill({ contentType: "text/javascript", body: `window.ym = (_id, method, goal) => { if (method === 'reachGoal') window.auditGoal(goal); };` })
    : route.abort());
  await context.addInitScript(() => localStorage.setItem("grani-cookie-consent", "all"));
  await page.goto("/test");
  await answerSelfTest(page);
  await expect(page.getByTestId("guest-big-five-result")).toBeVisible();
  await expect.poll(() => goals.filter(g => g === "result_view").length).toBe(1);
  expect(goals).toEqual(expect.arrayContaining(["test_start", "test_25", "test_50", "test_75", "test_finish"]));
  await page.getByRole("link", { name: "Сохранить результат", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
});
