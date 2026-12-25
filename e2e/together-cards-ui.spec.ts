import { expect, type Browser, type Page } from "@playwright/test";
import { test } from "./together-fixture";
import { BASE_URL, openCurrentQuestion, playCardsViaApi, uniqueName } from "./helpers";

const origin = { origin: BASE_URL };

test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

async function signedIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/api/dev/login?name=${encodeURIComponent(name)}`);
  return page;
}

async function pair(anna: Page, boris: Page) {
  const created = (await (await anna.request.post("/api/together/spaces", { data: { consent: true }, headers: origin })).json()) as { inviteUrl: string };
  const token = created.inviteUrl.split("/").at(-1)!;
  expect((await boris.request.post("/api/together/invite/request", { data: { token, consent: true }, headers: origin })).ok()).toBe(true);
  expect((await anna.request.post("/api/together/invite/confirm", { data: { accept: true }, headers: origin })).ok()).toBe(true);
}

test("two people play cards on the screens: wait, reveal, edit flag, continue, skip, paywall, pay", async ({ browser }) => {
  test.setTimeout(240_000);
  const anna = await signedIn(browser, uniqueName("Аня"));
  const boris = await signedIn(browser, uniqueName("Борис"));
  await pair(anna, boris);
  const secret = `тайный-ответ-${Date.now()}`;

  await anna.goto("/together");
  await boris.goto("/together");
  await expect(anna.getByRole("heading", { name: "Замечать хорошее" })).toBeVisible();
  await expect(anna.getByText("Знакомство с пространством", { exact: true })).toBeVisible();
  await expect(anna.getByRole("progressbar")).toHaveCount(0);
  await expect(anna.getByText("Вводная 1 из 3")).toBeVisible();
  await expect(anna.locator("[data-partner-status=none]")).toBeVisible();
  await anna.getByRole("button", { name: "История карточек" }).click();
  await expect(anna.getByText("История ещё впереди. Здесь появятся раскрытые и пропущенные карточки.")).toBeVisible();

  // Аня отвечает; Борис видит только статус, текст до его ответа не приходит ни в сеть, ни в страницу
  await openCurrentQuestion(anna);
  await anna.getByLabel(/Какой небольшой поступок/).fill(secret);
  await anna.getByRole("button", { name: "Отправить ответ" }).click();
  await expect(anna.getByRole("heading", { name: "Ваш ответ на месте" })).toBeVisible();
  await anna.getByRole("button", { name: "Проверить ответы" }).click();
  await expect(anna.getByText("Ответа партнёра пока нет. Возвращайтесь, когда вам удобно.")).toBeVisible();

  const borisCurrent = boris.waitForResponse((response) => response.url().endsWith("/api/together/cards/current") && response.request().method() === "GET");
  await boris.reload();
  expect(await (await borisCurrent).text()).not.toContain(secret);
  await expect(boris.getByText(/ответ есть\. Текст откроется/)).toBeVisible();
  await expect(boris.locator(".tc-answer textarea")).toBeHidden();
  await openCurrentQuestion(boris);
  expect(await boris.content()).not.toContain(secret);

  // Борис отвечает: ему сразу открывается итог; Аня после проверки видит тот же итог, а не следующую карточку
  await openCurrentQuestion(boris);
  await boris.getByLabel(/Какой небольшой поступок/).fill("Борис ответил");
  await boris.getByRole("button", { name: "Отправить ответ" }).click();
  await expect(boris.getByText("Борис ответил")).toBeVisible();
  const opening = boris.locator("[data-reply-opening]");
  const skipAnimation = opening.getByRole("button", { name: "Пропустить", exact: true });
  await expect(skipAnimation).toBeEnabled();
  await skipAnimation.click();
  await expect(opening).toHaveAttribute("data-reply-opening", "ready");
  await expect(boris.getByText(secret)).toBeVisible();
  if (process.env.WAVE_TWO_QA_OUTPUT) {
    await boris.setViewportSize({ width: 375, height: 812 });
    await opening.scrollIntoViewIfNeeded();
    await boris.screenshot({ path: `${process.env.WAVE_TWO_QA_OUTPUT}/answers-opening-375.png`, scale: "css" });
  }
  await anna.getByRole("button", { name: "Проверить ответы" }).click();
  await expect(anna.getByText("Борис ответил")).toBeVisible();
  await expect(anna.getByText("Карточка 1 · ответы открыты")).toBeVisible();
  await anna.getByRole("button", { name: "Скрыть историю" }).click();

  // Выбор для книги сохраняется и не ставит партнёру отметку «изменено»
  // Галочка меняется только после ответа сервера, поэтому click и ожидание, а не check()
  await anna.getByLabel("Хочу выбрать свой ответ для будущей книги").click();
  await expect(anna.getByLabel("Хочу выбрать свой ответ для будущей книги")).toBeChecked();
  // Галочка подтверждена сервером: после перезагрузки она на месте
  await anna.reload();
  await expect(anna.getByLabel("Хочу выбрать свой ответ для будущей книги")).toBeChecked();
  await boris.reload();
  await expect(boris.getByText(secret)).toBeVisible();
  await expect(opening).toHaveAttribute("data-reply-opening", "ready");
  await expect(boris.getByText("изменено")).toHaveCount(0);

  // Правка текста после раскрытия показывается партнёру отметкой
  await anna.getByRole("button", { name: "Изменить мой ответ" }).click();
  await openCurrentQuestion(anna);
  await anna.getByLabel(/Какой небольшой поступок/).fill(`${secret} (поправка)`);
  await anna.getByRole("button", { name: "Сохранить изменения" }).click();
  await boris.reload();
  await expect(boris.getByText(/· изменено/)).toBeVisible();

  // «Сделали вместе» уходит вместе с «Продолжить»; итог держится до личного «Продолжить», в том числе после перезагрузки
  await anna.getByLabel("Сделали вместе").check();
  await anna.reload();
  await expect(anna.getByRole("button", { name: "Продолжить" })).toBeVisible();
  await anna.getByLabel("Сделали вместе").check();
  await anna.getByRole("button", { name: "Продолжить" }).click();
  await expect(anna.getByText("Карточка 2")).toBeVisible();
  await expect(boris.getByText(/Отметка .*: действие сделано/)).toHaveCount(0);
  await boris.reload();
  await expect(boris.getByText(/Отметка .*: действие сделано/)).toBeVisible();
  await boris.getByRole("button", { name: "Продолжить" }).click();
  await expect(boris.getByText("Карточка 2")).toBeVisible();

  // Борис пропускает вторую карточку: итог виден ему после перезагрузки и Ане, текст не раскрывается
  await openCurrentQuestion(anna);
  await anna.getByLabel(/Какое маленькое действие/).fill("Мой ответ на вторую");
  await anna.getByRole("button", { name: "Отправить ответ" }).click();
  await boris.getByRole("button", { name: "Пропустить карточку" }).click();
  await boris.getByRole("button", { name: "Да, пропустить" }).click();
  await expect(boris.getByRole("heading", { name: "Карточка пропущена" })).toBeVisible();
  await boris.reload();
  await expect(boris.getByRole("heading", { name: "Карточка пропущена" })).toBeVisible();
  await anna.reload();
  await expect(anna.getByRole("heading", { name: "Карточка пропущена" })).toBeVisible();
  await expect(anna.getByText("Только вам")).toBeVisible();
  for (const page of [boris, anna]) await page.getByRole("button", { name: "Продолжить" }).click();

  // История сохраняется; главная показывает тему без общего счётчика
  await expect(anna.getByText("Знакомство с пространством", { exact: true })).toBeVisible();
  await anna.getByRole("button", { name: "История карточек" }).click();
  await expect(anna.getByText("Карточка 2 · пропущена")).toBeVisible();
  await expect(anna.getByText("Карточка 1 · ответы открыты")).toBeVisible();

  // Платная карточка закрыта, пока нет доступа; после оплаты возвращаемся к той же карточке
  await playCardsViaApi(anna, boris, 1);
  await anna.reload();
  await boris.reload();
  await expect(boris.getByRole("heading", { name: "Продолжите вдвоём" })).toBeVisible();
  await expect(boris.getByRole("button", { name: "Пропустить карточку" })).toHaveCount(0);
  const lockedTitle = await boris.locator("[data-card-heading]").innerText();
  await openCurrentQuestion(boris);
  await expect(boris.getByText("Вводные карточки позади")).toBeVisible();
  await expect(boris.getByText("30 дней на двоих", { exact: true })).toBeVisible();
  await expect(boris.getByText("Платит один — доступ открыт обоим. Разовая оплата, без автопродления.")).toBeVisible();
  await expect(boris.getByRole("button", { name: "История карточек" })).toBeVisible();
  await boris.getByLabel("Электронная почта для чека").fill("anna@example.ru");
  const paymentPath = "**/api/together/purchases";
  await boris.route(paymentPath, (route) => route.fulfill({ status: 503, json: { ok: false, error: "payments_unavailable" } }));
  await boris.getByRole("button", { name: "Перейти к оплате 399 ₽" }).click();
  await expect(boris.locator("form").filter({ has: boris.getByLabel("Электронная почта для чека") }).getByRole("alert")).toHaveText("Оплата пока недоступна. Возвращайтесь позже, ничего не списано.");
  await expect(boris.getByLabel("Электронная почта для чека")).toHaveValue("anna@example.ru");
  await boris.unroute(paymentPath);
  await boris.getByRole("button", { name: "Перейти к оплате 399 ₽" }).click();
  await expect(boris).toHaveURL(/\/dev\/pay\/fake-/);
  await boris.getByRole("button", { name: "Оплатить" }).click();
  await expect(boris.getByRole("heading", { name: "Доступ открыт для двоих" })).toBeVisible({ timeout: 60_000 });
  await expect(boris.getByRole("heading", { name: lockedTitle })).toBeVisible();
  await openCurrentQuestion(boris);
  await expect(boris.getByRole("button", { name: "Отправить ответ" })).toBeVisible();

  // Выход закрывает карточки для обоих
  await boris.locator("details[data-space-settings] > summary").click();
  await boris.getByRole("button", { name: "Выйти из пространства" }).click();
  await boris.getByLabel("Я понимаю последствия").check();
  await boris.getByRole("button", { name: "Выйти из пространства" }).last().click();
  await expect(boris.getByRole("button", { name: "Создать и получить приглашение" })).toBeVisible();
  await anna.reload();
  // Без пространства человек видит витрину; создание — на следующем шаге
  await expect(anna.getByRole("heading", { level: 1 })).toHaveText(/Вопросы для пары\s*—\s*чтобы стать ближе/);
  await expect(anna.getByRole("link", { name: /^Создать пространство для двоих/ }).first()).toHaveAttribute("href", "/together/start");
});

test("an edit that started before the reveal is not silently turned into an edit after it", async ({ browser }) => {
  test.setTimeout(120_000);
  const anna = await signedIn(browser, uniqueName("Аня"));
  const boris = await signedIn(browser, uniqueName("Борис"));
  await pair(anna, boris);

  await anna.goto("/together");
  await openCurrentQuestion(anna);
  await anna.getByLabel(/Какой небольшой поступок/).fill("Первый вариант Ани");
  await anna.getByRole("button", { name: "Отправить ответ" }).click();
  await expect(anna.getByRole("heading", { name: "Ваш ответ на месте" })).toBeVisible();

  // Аня начинает править, а Борис за это время отвечает: ответы открываются
  await anna.getByRole("button", { name: "Изменить ответ" }).click();
  await openCurrentQuestion(anna);
  await anna.getByLabel(/Какой небольшой поступок/).fill("Исправленный вариант Ани");
  const current = (await (await boris.request.get("/api/together/cards/current")).json()) as { card: { id: string } };
  expect((await boris.request.put(`/api/together/cards/${current.card.id}/answer`, { data: { fields: { answer: "Борис ответил" } }, headers: origin })).ok()).toBe(true);

  // Аня возвращается на вкладку: набранный текст сохранён, о раскрытии сказано явно
  await anna.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(anna.getByText(/Пока вы правили, ответы открылись\. Партнёр уже мог прочитать/)).toBeVisible();
  await expect(anna.getByLabel(/Какой небольшой поступок/)).toHaveValue("Исправленный вариант Ани");

  // Сохранение осознанное, и результат назван правдиво
  await anna.getByRole("button", { name: "Сохранить изменения" }).click();
  await expect(anna.getByText(/партнёр увидел прежний текст, а ваша правка отмечена как изменение/)).toBeVisible();
  await expect(anna.getByText("Исправленный вариант Ани")).toBeVisible();
});


test("history displays every text field from the original card without exposing skipped partner answers", async ({ browser }) => {
  const anna = await signedIn(browser, uniqueName("Анна"));
  const boris = await signedIn(browser, uniqueName("Борис"));
  await pair(anna, boris);
  const fields = [{ id: "idea", type: "short_text", label: "Идея", required: true }, { id: "when", type: "short_text", label: "Когда", required: false }, { id: "share", type: "boolean", label: "Для книги", required: false }];
  await anna.route("**/api/together/history", (route) => route.fulfill({ json: { ok: true, items: [
    { id: "multi", position: 2, title: "Наш ритуал", prompt: "Что попробуем?", fields, outcome: "revealed", mine: { fields: { idea: "Гулять вечером", when: "В субботу", share: true }, revision: 1 }, partner: { status: "answered", fields: { idea: "Пить чай вместе", when: "По воскресеньям" } } },
    { id: "skipped", position: 1, title: "Пропущенный ритуал", prompt: "Что попробуем?", fields, outcome: "skipped", mine: { fields: { idea: "Только мой текст" }, revision: 1 }, partner: { status: "answered", fields: { idea: "Не показывать" } } },
  ], next: null } }));
  await anna.goto("/together");
  await anna.getByRole("button", { name: "История карточек" }).click();
  await anna.getByRole("button", { name: /Наш ритуал/ }).click();
  const dialog = anna.getByRole("dialog", { name: "Наш ритуал" });
  for (const text of ["Гулять вечером", "В субботу", "Пить чай вместе", "По воскресеньям"]) await expect(dialog.getByText(text, { exact: true })).toBeVisible();
  await expect(dialog.getByText("Для книги")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Закрыть", exact: true }).click();
  await anna.getByRole("button", { name: /Пропущенный ритуал/ }).click();
  const skipped = anna.getByRole("dialog", { name: "Пропущенный ритуал" });
  await expect(skipped.getByText("Только мой текст")).toBeVisible();
  await expect(skipped.getByText("Не показывать")).toHaveCount(0);
});

test("a pending payment return blocks a second checkout until the server resolves it", async ({ browser }) => {
  const anna = await signedIn(browser, uniqueName("Аня"));
  const boris = await signedIn(browser, uniqueName("Борис"));
  await pair(anna, boris);
  await playCardsViaApi(anna, boris, 3);
  const result = await boris.request.post("/api/together/purchases", { data: { email: "synthetic@example.ru" }, headers: origin });
  expect(result.ok()).toBe(true);
  const purchase = await result.json() as { purchaseId: string; url: string };
  await boris.goto(`/together?purchase=${purchase.purchaseId}`);
  await expect(boris.getByRole("heading", { name: "Проверяем оплату" })).toBeVisible();
  await expect(boris.getByRole("heading", { name: "Продолжите вдвоём" })).toBeVisible();
  await expect(boris.getByRole("button", { name: "Перейти к оплате 399 ₽" })).toHaveCount(0);
  await expect(boris.getByRole("link", { name: "Проверить предыдущий платёж" })).toBeVisible();
  await boris.goto(purchase.url);
  await boris.getByRole("button", { name: "Оплатить" }).click();
  await expect(boris.getByRole("heading", { name: "Доступ открыт для двоих" })).toBeVisible({ timeout: 60_000 });
  await expect(boris.getByText(/Доступ действует до/)).toBeVisible();
  await openCurrentQuestion(boris);
  await expect(boris.getByRole("button", { name: "Отправить ответ" })).toBeVisible();
});
