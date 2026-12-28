import { ATTACHMENT_PAIR_PRODUCTS, canBuy, EXTRA_KINDS, friendsReportDue, isProduct, isTogetherProduct, pairProductFor, PRODUCT_PRICES, productTarget, reportKindsFor, type ExtraKind, type GenerateJob, type Product, type PurchaseProduct } from "@grani/core";
import {
  attachPayment,
  countFriendResponses,
  createPurchase,
  findOpenPurchase,
  findOpenPurchaseForShortPair,
  findOpenPurchaseOfProduct,
  getInviteForResult,
  getPairForMember,
  getShortPairForMember,
  getPurchase,
  getPurchaseByPaymentId,
  getResultForOwner,
  getShortResultForOwner,
  hasPaidShortProduct,
  listOwnedProducts,
  listReports,
  markPurchaseCanceled,
  markPurchaseSucceeded,
  type Database,
  type PurchaseRecord,
  type OwnedTarget,
  type PurchaseStatus,
} from "@grani/db";
import { matchesPurchase, type PaymentGateway } from "./payments/gateway";
import { healTogetherAccess } from "./together-payments";

export type PaymentsDeps = {
  db: Database;
  gateway: PaymentGateway;
  appUrl: string;
  now: () => Date;
  enqueueGenerate: (job: GenerateJob) => Promise<void>;
  // Оплата принята, чек владелица формирует вручную: напоминание уходит ей одним сообщением на окно времени
  remindReceipts: (now: Date) => Promise<void>;
  // Владелица сайта получает разборы бесплатно — без ЮKassa и без чека
  isOwner: (userId: string) => Promise<boolean>;
  // Дополнительные отчёты ставятся вместе с полным разбором только при включённом флаге: задача, завершённая как «пропущено», заняла бы id
  extras?: Readonly<Partial<Record<ExtraKind, boolean>>>;
};
export type StartPurchaseOutcome = { ok: true; url: string } | { ok: false; error: "email_required" | "invalid_email" | "not_found" | "not_available" | "partner_paying" | "payment_failed" };
// since — с какого момента считать ожидание: создание покупки, а у оплаченной время оплаты (ISO-строка)
export type PurchaseView = { id: string; product: Product; status: PurchaseStatus; ready: boolean; reportUrl: string; free: boolean; since: string };

const REUSE_WINDOW_MS = 30 * 60_000;
const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Почта для чека «Мой налог»: чек самозанятая выписывает вручную и отправляет на этот адрес
export function normalizeReceiptEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email) ? email : null;
}

// Попадает в чек «Мой налог» — название услуги, до 128 знаков
export const PRODUCT_DESCRIPTIONS: Readonly<Record<PurchaseProduct, string>> = {
  full: "Полный разбор личности «Грани»",
  chapter_money: "Глава «Деньги» к разбору личности «Грани»",
  chapter_conflict: "Глава «Конфликты» к разбору личности «Грани»",
  chapter_stress: "Глава «Стресс» к разбору личности «Грани»",
  chapter_relationships: "Глава «Отношения» к разбору личности «Грани»",
  chapters_all: "Четыре главы к разбору личности «Грани»",
  pair: "Разбор совместимости пары «Грани»",
  together_30d: "Доступ к «Грани. Вдвоём» на 30 дней для двоих",
  attachment_solo: "Личный разбор типа привязанности «Грани»",
  attachment_pair: "Разбор пары по типу привязанности «Грани»",
  attachment_pair_discount: "Разбор пары по типу привязанности «Грани»",
};

// Личный разбор короткого теста принадлежит пользователю по тесту, а не одному результату: после повторного
// прохождения второй раз он не продаётся
async function ownedFor(db: Database, userId: string, product: Product, target: OwnedTarget): Promise<Product[]> {
  if (product === "attachment_solo") return (await hasPaidShortProduct(db, { userId, product })) ? [product] : [];
  return listOwnedProducts(db, target);
}

async function resolveTarget(db: Database, userId: string, product: Product, targetId: string): Promise<OwnedTarget | null> {
  const kind = productTarget(product);
  if (kind === "short_result") return (await getShortResultForOwner(db, targetId, userId)) ? { shortResultId: targetId } : null;
  if (kind === "short_pair") return (await getShortPairForMember(db, targetId, userId)) ? { shortPairId: targetId } : null;
  if (kind === "pair") return (await getPairForMember(db, targetId, userId)) ? { pairId: targetId } : null;
  return (await getResultForOwner(db, targetId, userId)) ? { resultId: targetId } : null;
}

const purchaseTarget = (purchase: PurchaseRecord): OwnedTarget | null =>
  purchase.shortResultId
    ? { shortResultId: purchase.shortResultId }
    : purchase.shortPairId
      ? { shortPairId: purchase.shortPairId }
      : purchase.pairId
      ? { pairId: purchase.pairId }
      : purchase.resultId
        ? { resultId: purchase.resultId }
        : null;

// Разборы коротких тестов собираются из готовых блоков при показе: генерировать нечего
function jobsFor(product: Product, target: OwnedTarget): GenerateJob[] {
  if ("shortResultId" in target || "shortPairId" in target) return [];
  if ("pairId" in target) return [{ kind: "pair", pairId: target.pairId }];
  return reportKindsFor(product).flatMap((kind): GenerateJob[] => (kind === "pair" ? [] : [{ kind, resultId: target.resultId }]));
}

async function friendsCount(db: Database, resultId: string): Promise<number> {
  const invite = await getInviteForResult(db, resultId);
  return invite ? countFriendResponses(db, invite.id) : 0;
}

async function enqueuePaid(deps: PaymentsDeps, purchase: PurchaseRecord): Promise<void> {
  const target = purchaseTarget(purchase);
  if (!target) return;
  if (!isProduct(purchase.product)) return;
  const jobs = jobsFor(purchase.product, target);
  if ("resultId" in target && purchase.product === "full") {
    if (friendsReportDue(["full"], await friendsCount(deps.db, target.resultId))) jobs.push({ kind: "friends", resultId: target.resultId });
    // Дополнительных отчётов нет в jobsFor: страница оплаты не должна ждать отчёт, у которого есть запасной вариант
    for (const kind of EXTRA_KINDS) if (deps.extras?.[kind] === true) jobs.push({ kind, resultId: target.resultId });
  }
  for (const job of jobs) await deps.enqueueGenerate(job);
}

// Напоминание о чеке не должно ломать выдачу оплаченного: при сбое оплата остаётся в списке на странице чеков
async function remindAboutReceipt(deps: PaymentsDeps): Promise<void> {
  try {
    await deps.remindReceipts(deps.now());
  } catch (error) {
    console.error("receipts reminder failed", { error: String(error) });
  }
}

async function fulfillPaid(deps: PaymentsDeps, purchase: PurchaseRecord): Promise<void> {
  await remindAboutReceipt(deps);
  if (!isTogetherProduct(purchase.product)) return enqueuePaid(deps, purchase);
  const outcome = await healTogetherAccess(deps, purchase.id);
  // Деньги приняты, а доступ выдать нельзя (пространство закрыто): покупка попадёт в список владельца
  if (outcome && !outcome.ok) console.warn("paid together access was not granted", { purchaseId: purchase.id, reason: outcome.reason });
}

// Покупка за 0 ₽ сразу оплачена: генерация ставится так же, как после настоящей оплаты
async function grantFree(deps: PaymentsDeps, p: { userId: string; product: Product; target: OwnedTarget }): Promise<string> {
  const purchase = await createPurchase(deps.db, { userId: p.userId, product: p.product, target: p.target, amountKopecks: 0 });
  if (await markPurchaseSucceeded(deps.db, purchase.id, deps.now())) await enqueuePaid(deps, purchase);
  return new URL(`/purchases/${purchase.id}`, deps.appUrl).toString();
}

export async function startPurchase(
  deps: PaymentsDeps,
  p: { userId: string; product: unknown; targetId: unknown; email: unknown },
): Promise<StartPurchaseOutcome> {
  if (!isProduct(p.product) || typeof p.targetId !== "string") return { ok: false, error: "not_found" };
  // Цену разбора пары выбирает сервер: скидка положена, только если плательщик купил личный разбор
  const product = (ATTACHMENT_PAIR_PRODUCTS as readonly Product[]).includes(p.product)
    ? pairProductFor(await hasPaidShortProduct(deps.db, { userId: p.userId, product: "attachment_solo" }))
    : p.product;
  const target = await resolveTarget(deps.db, p.userId, product, p.targetId);
  if (!target) return { ok: false, error: "not_found" };
  if (!canBuy(product, await ownedFor(deps.db, p.userId, product, target))) return { ok: false, error: "not_available" };
  if (await deps.isOwner(p.userId)) return { ok: true, url: await grantFree(deps, { userId: p.userId, product, target }) };

  // Почту спрашиваем только тогда, когда покупка действительно пойдёт в ЮKassa
  if (typeof p.email !== "string" || p.email.trim() === "") return { ok: false, error: "email_required" };
  const email = normalizeReceiptEmail(p.email);
  if (!email) return { ok: false, error: "invalid_email" };

  const since = new Date(deps.now().getTime() - REUSE_WINDOW_MS);
  const open =
    product === "attachment_solo"
      ? await findOpenPurchaseOfProduct(deps.db, { userId: p.userId, product, since })
      : "shortPairId" in target
        ? await findOpenPurchaseForShortPair(deps.db, { shortPairId: target.shortPairId, products: ATTACHMENT_PAIR_PRODUCTS, since })
        : await findOpenPurchase(deps.db, { userId: p.userId, product, target, since });
  // Партнёр уже оплачивает разбор пары: второй оплаты не открываем
  if (open && open.userId !== p.userId) return { ok: false, error: "partner_paying" };
  if (open?.confirmationUrl) {
    // Адрес уже закреплён за этим платежом в ЮKassa.
    if (open.receiptEmail !== email) return { ok: false, error: "payment_failed" };
    return { ok: true, url: open.confirmationUrl };
  }

  const purchase = await createPurchase(deps.db, { userId: p.userId, product, target, amountKopecks: PRODUCT_PRICES[product], receiptEmail: email });
  try {
    const payment = await deps.gateway.createPayment({
      purchaseId: purchase.id,
      amountKopecks: purchase.amountKopecks,
      receiptEmail: email,
      description: PRODUCT_DESCRIPTIONS[product],
      returnUrl: new URL(`/purchases/${purchase.id}`, deps.appUrl).toString(),
    });
    if (!matchesPurchase(deps.gateway, payment, purchase.id, purchase.amountKopecks) || !payment.confirmationUrl) throw new Error("Unexpected checkout");
    await attachPayment(deps.db, purchase.id, { paymentId: payment.id, confirmationUrl: payment.confirmationUrl });
    return { ok: true, url: payment.confirmationUrl };
  } catch (error) {
    console.error("payment was not created", { purchaseId: purchase.id, error: String(error) });
    await markPurchaseCanceled(deps.db, purchase.id);
    return { ok: false, error: "payment_failed" };
  }
}

// Единственное место, где меняется статус покупки: по ответу API шлюза, а не по телу уведомления
export async function syncPayment(deps: PaymentsDeps, paymentId: string): Promise<PurchaseRecord | null> {
  const purchase = await getPurchaseByPaymentId(deps.db, paymentId);
  if (!purchase) return null;
  if (purchase.status !== "pending") {
    // Выдача периода могла оборваться между статусом и записью: догоняем при повторном уведомлении
    if (purchase.status === "succeeded" && isTogetherProduct(purchase.product)) await healTogetherAccess(deps, purchase.id);
    return purchase;
  }
  const payment = await deps.gateway.getPayment(paymentId);
  if (!payment) return purchase;
  if (payment.id !== paymentId || !matchesPurchase(deps.gateway, payment, purchase.id, purchase.amountKopecks)) {
    console.warn("payment does not match the purchase", { purchaseId: purchase.id, paymentId });
    return purchase;
  }
  if (payment.status === "succeeded" && payment.paid) {
    if (await markPurchaseSucceeded(deps.db, purchase.id, deps.now())) await fulfillPaid(deps, purchase);
  } else if (payment.status === "canceled") {
    await markPurchaseCanceled(deps.db, purchase.id);
  }
  return getPurchase(deps.db, purchase.id);
}

export async function getPurchaseView(deps: PaymentsDeps, p: { purchaseId: string; userId: string }): Promise<PurchaseView | null> {
  let purchase = await getPurchase(deps.db, p.purchaseId);
  if (!purchase || purchase.userId !== p.userId) return null;
  if (purchase.status === "pending" && purchase.yookassaPaymentId) purchase = (await syncPayment(deps, purchase.yookassaPaymentId)) ?? purchase;
  // Покупки «Вдвоём» читаются своим маршрутом; в представлении отчётов их нет
  if (!isProduct(purchase.product)) return null;

  const target = purchaseTarget(purchase);
  const reportUrl = !target
    ? "/me"
    : "shortResultId" in target
      ? `/short/${target.shortResultId}#report`
      : "shortPairId" in target
        ? `/short-pair/${target.shortPairId}`
        : "pairId" in target
        ? `/pair/${target.pairId}`
        : `/report/${target.resultId}`;
  const free = purchase.amountKopecks === 0;
  const since = (purchase.status === "succeeded" ? (purchase.paidAt ?? purchase.createdAt) : purchase.createdAt).toISOString();
  if (!target) return { id: purchase.id, product: purchase.product, status: purchase.status, ready: false, reportUrl, free, since };

  // Разборы коротких тестов собираются при показе: готовы сразу после оплаты
  if ("shortResultId" in target || "shortPairId" in target) return { id: purchase.id, product: purchase.product, status: purchase.status, ready: purchase.status === "succeeded", reportUrl, free, since };

  const kinds = new Set((await listReports(deps.db, target)).map((report) => report.kind));
  const ready = jobsFor(purchase.product, target).every((job) => kinds.has(job.kind));
  // Задачи могли не встать в очередь в момент оплаты — ставим недостающие ещё раз, id задачи тот же
  if (purchase.status === "succeeded" && !ready) {
    for (const job of jobsFor(purchase.product, target)) if (!kinds.has(job.kind)) await deps.enqueueGenerate(job);
  }
  return { id: purchase.id, product: purchase.product, status: purchase.status, ready, reportUrl, free, since };
}
