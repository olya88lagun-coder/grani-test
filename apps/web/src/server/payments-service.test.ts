import { FRIEND_ITEMS } from "@grani/content";
import {
  addFriendResponse,
  createPurchase,
  createTestDb,
  getOrCreateInvite,
  getPurchase,
  saveReport,
  seedPair,
  seedTogetherSpace,
  seedUserWithResult,
  type Database,
} from "@grani/db/testing";
import type { GenerateJob } from "@grani/core";
import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";
import { createFakeGateway, type FakeGateway } from "./payments/fake";
import type { GatewayPayment } from "./payments/gateway";
import { getPurchaseView, startPurchase, syncPayment, type PaymentsDeps } from "./payments-service";

const APP_URL = "http://localhost:3000";
const NOW = new Date("2026-09-22T10:00:00Z");
const EMAIL = "anna@example.ru";

let db: Database;
let store: Map<string, GatewayPayment>;
let gateway: FakeGateway;
let deps: PaymentsDeps;
let enqueue: Mock<(job: GenerateJob) => Promise<void>>;
let remind: Mock<(now: Date) => Promise<void>>;
let anna: { userId: string; resultId: string };

beforeEach(async () => {
  db = await createTestDb();
  store = new Map();
  gateway = createFakeGateway({ appUrl: APP_URL, store });
  enqueue = vi.fn<(job: GenerateJob) => Promise<void>>().mockResolvedValue(undefined);
  remind = vi.fn<(now: Date) => Promise<void>>().mockResolvedValue(undefined);
  deps = { db, gateway, appUrl: APP_URL, now: () => NOW, enqueueGenerate: enqueue, remindReceipts: remind, isOwner: async () => false };
  anna = await seedUserWithResult(db, { externalId: "anna" });
});

const paymentOf = (url: string) => url.split("/dev/pay/")[1]!;

async function buyAndPay(product: string, targetId = anna.resultId, userId = anna.userId) {
  const outcome = await startPurchase(deps, { userId, product, targetId, email: EMAIL });
  if (!outcome.ok) throw new Error(outcome.error);
  gateway.complete(paymentOf(outcome.url), "succeeded");
  return syncPayment(deps, paymentOf(outcome.url));
}

describe("startPurchase", () => {
  test("creates a payment for the server price and returns the payment page", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });

    expect(outcome.ok).toBe(true);
    const payment = store.get(paymentOf(outcome.ok ? outcome.url : ""))!;
    expect(payment.amountKopecks).toBe(29900);
    expect(await getPurchase(db, payment.purchaseId!)).toMatchObject({ status: "pending", yookassaPaymentId: payment.id, product: "full" });
  });

  test("reuses the payment page of a recent unfinished purchase", async () => {
    const first = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const second = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });

    expect(second).toEqual(first);
    expect(store.size).toBe(1);
  });

  test("refuses unknown products, foreign targets and what the rules do not allow", async () => {
    const boris = await seedUserWithResult(db, { externalId: "boris" });

    expect(await startPurchase(deps, { userId: anna.userId, product: "gold", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "not_found" });
    expect(await startPurchase(deps, { userId: boris.userId, product: "full", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "not_found" });
    expect(await startPurchase(deps, { userId: anna.userId, product: "pair", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "not_found" });
    expect(await startPurchase(deps, { userId: anna.userId, product: "chapter_money", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "not_available" });
    await buyAndPay("full");
    expect(await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "not_available" });
  });

  test("keeps the receipt email, normalised, and refuses a missing or broken one", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: "  Anna@Example.RU " });
    const payment = store.get(paymentOf(outcome.ok ? outcome.url : ""))!;
    expect(await getPurchase(db, payment.purchaseId!)).toMatchObject({ receiptEmail: "anna@example.ru" });

    for (const email of [undefined, "", "  ", 42]) {
      expect(await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email })).toEqual({ ok: false, error: "email_required" });
    }
    for (const email of ["anna", "anna@ru", "a b@example.ru", `${"a".repeat(250)}@example.ru`]) {
      expect(await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email })).toEqual({ ok: false, error: "invalid_email" });
    }
  });

  test("a changed email never reuses an existing payment or replaces its address", async () => {
    const first = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const second = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: "other@example.ru" });
    expect(second.ok).toBe(false);
    expect(store.size).toBe(1);
    const payment = store.get(paymentOf(first.ok ? first.url : ""))!;
    expect(await getPurchase(db, payment.purchaseId!)).toMatchObject({ receiptEmail: EMAIL });
  });

  test("the owner gets the report for free: no payment, no email, generation starts at once", async () => {
    deps = { ...deps, isOwner: async (userId) => userId === anna.userId };

    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: undefined });

    expect(outcome.ok).toBe(true);
    const purchaseId = (outcome.ok ? outcome.url : "").split("/purchases/")[1]!;
    expect(store.size).toBe(0);
    expect(await getPurchase(db, purchaseId)).toMatchObject({ status: "succeeded", amountKopecks: 0, yookassaPaymentId: null, receiptEmail: null });
    expect(enqueue).toHaveBeenCalledWith({ kind: "full", resultId: anna.resultId });
    expect(await getPurchaseView(deps, { purchaseId, userId: anna.userId })).toMatchObject({ free: true });
    // Купленное второй раз не выдаётся
    expect(await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: undefined })).toEqual({ ok: false, error: "not_available" });
  });

  test("the owner cannot open someone else's result for free", async () => {
    const boris = await seedUserWithResult(db, { externalId: "boris" });
    deps = { ...deps, isOwner: async (userId) => userId === boris.userId };
    expect(await startPurchase(deps, { userId: boris.userId, product: "full", targetId: anna.resultId, email: undefined })).toEqual({ ok: false, error: "not_found" });
  });

  test("a failed payment request cancels the purchase", async () => {
    deps.gateway = { ...gateway, createPayment: vi.fn().mockRejectedValue(new Error("503")) };

    expect(await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "payment_failed" });
  });
});

describe("receipts reminder", () => {
  test("a paid purchase reminds the owner once, however many times the payment is checked", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const paymentId = paymentOf(outcome.ok ? outcome.url : "");

    await syncPayment(deps, paymentId);
    expect(remind).not.toHaveBeenCalled();
    gateway.complete(paymentId, "succeeded");
    await syncPayment(deps, paymentId);
    await syncPayment(deps, paymentId);

    expect(remind).toHaveBeenCalledTimes(1);
    expect(remind).toHaveBeenCalledWith(NOW);
  });

  test("a canceled payment and a free purchase of the owner need no receipt, so nobody is reminded", async () => {
    const canceled = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    gateway.complete(paymentOf(canceled.ok ? canceled.url : ""), "canceled");
    await syncPayment(deps, paymentOf(canceled.ok ? canceled.url : ""));
    deps = { ...deps, isOwner: async (userId) => userId === anna.userId };
    await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: undefined });

    expect(remind).not.toHaveBeenCalled();
  });

  test("a failed reminder never breaks the paid purchase: it still succeeds and generation still starts", async () => {
    remind.mockRejectedValue(new Error("queue is down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const purchase = await buyAndPay("full");

    expect(purchase?.status).toBe("succeeded");
    expect(enqueue).toHaveBeenCalledWith({ kind: "full", resultId: anna.resultId });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("syncPayment", () => {
  test("a pending payment changes nothing, a paid one succeeds once and enqueues generation once", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const paymentId = paymentOf(outcome.ok ? outcome.url : "");

    expect((await syncPayment(deps, paymentId))?.status).toBe("pending");
    gateway.complete(paymentId, "succeeded");
    expect((await syncPayment(deps, paymentId))?.status).toBe("succeeded");
    await syncPayment(deps, paymentId);

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith({ kind: "full", resultId: anna.resultId });
  });

  test("ignores a payment whose amount or purchase does not match", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const paymentId = paymentOf(outcome.ok ? outcome.url : "");
    store.set(paymentId, { ...store.get(paymentId)!, status: "succeeded", paid: true, amountKopecks: 100 });

    expect((await syncPayment(deps, paymentId))?.status).toBe("pending");
    expect(enqueue).not.toHaveBeenCalled();
    expect(await syncPayment(deps, "unknown")).toBeNull();
  });

  test("mismatched provider replies never grant access", async () => {
    const spy = vi.spyOn(gateway, "createPayment");
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ receiptEmail: EMAIL }));
    const id = paymentOf(outcome.ok ? outcome.url : "");
    const valid = { ...store.get(id)!, status: "succeeded" as const, paid: true };
    for (const change of [{ test: false }, { test: null }, { currency: "USD" }, { currency: null }, { id: "foreign" }, { paid: false }, { purchaseId: "other" }]) {
      store.set(id, { ...valid, ...change });
      expect((await syncPayment(deps, id))?.status).toBe("pending");
    }
    expect(enqueue).not.toHaveBeenCalled();
    expect(remind).not.toHaveBeenCalled();
  });

  test("a canceled payment cancels the purchase", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const paymentId = paymentOf(outcome.ok ? outcome.url : "");
    gateway.complete(paymentId, "canceled");

    expect((await syncPayment(deps, paymentId))?.status).toBe("canceled");
  });

  test("the bundle enqueues four chapters, the pair report goes to the pair", async () => {
    await buyAndPay("full");
    enqueue.mockClear();
    await buyAndPay("chapters_all");
    const { pairId, b } = await seedPair(db);
    await buyAndPay("pair", pairId, b.userId);

    expect(enqueue.mock.calls.map((call) => call[0])).toEqual([
      { kind: "chapter_money", resultId: anna.resultId },
      { kind: "chapter_conflict", resultId: anna.resultId },
      { kind: "chapter_stress", resultId: anna.resultId },
      { kind: "chapter_relationships", resultId: anna.resultId },
      { kind: "pair", pairId },
    ]);
  });

  test("the full report brings the friends section when three friends already answered", async () => {
    const { id: inviteId } = await getOrCreateInvite(db, anna.resultId);
    const answers = Object.fromEntries(FRIEND_ITEMS.map((item) => [item.id, 3 as const]));
    for (const device of ["a", "b", "c"]) await addFriendResponse(db, { inviteId, answers, deviceHash: device });

    await buyAndPay("full");

    expect(enqueue).toHaveBeenCalledWith({ kind: "friends", resultId: anna.resultId });
  });
});

describe("getPurchaseView", () => {
  test("syncs a pending purchase, reports readiness and hides other people's purchases", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const payment = store.get(paymentOf(outcome.ok ? outcome.url : ""))!;
    gateway.complete(payment.id, "succeeded");
    const purchaseId = payment.purchaseId!;

    expect(await getPurchaseView(deps, { purchaseId, userId: anna.userId })).toEqual({
      id: purchaseId,
      product: "full",
      status: "succeeded",
      ready: false,
      reportUrl: `/report/${anna.resultId}`,
      free: false,
      since: NOW.toISOString(),
    });
    await saveReport(db, { target: { resultId: anna.resultId }, kind: "full", sections: {}, source: "fallback" });
    expect((await getPurchaseView(deps, { purchaseId, userId: anna.userId }))?.ready).toBe(true);
    expect(await getPurchaseView(deps, { purchaseId, userId: "00000000-0000-0000-0000-000000000000" })).toBeNull();
  });

  test("counts the waiting from the creation of an unconfirmed purchase and from the payment of a paid one", async () => {
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "full", targetId: anna.resultId, email: EMAIL });
    const payment = store.get(paymentOf(outcome.ok ? outcome.url : ""))!;
    const purchaseId = payment.purchaseId!;

    const pending = await getPurchaseView(deps, { purchaseId, userId: anna.userId });
    expect(pending?.status).toBe("pending");
    expect(Math.abs(Date.now() - Date.parse(pending!.since))).toBeLessThan(60_000);

    gateway.complete(payment.id, "succeeded");
    expect((await getPurchaseView(deps, { purchaseId, userId: anna.userId }))?.since).toBe(NOW.toISOString());
  });

  test("enqueues missing reports of a paid purchase again", async () => {
    await buyAndPay("full");
    const purchaseId = [...store.values()][0]!.purchaseId!;
    enqueue.mockClear();

    await getPurchaseView(deps, { purchaseId, userId: anna.userId });

    expect(enqueue).toHaveBeenCalledWith({ kind: "full", resultId: anna.resultId });
  });
});

describe("together purchases are invisible to report views", () => {
  test("getPurchaseView returns nothing for a together purchase", async () => {
    const space = await seedTogetherSpace(db);
    const purchase = await createPurchase(db, {
      userId: space.initiatorId,
      product: "together_30d",
      target: { spaceId: space.spaceId },
      amountKopecks: 39_900,
    });

    expect(await getPurchaseView(deps, { purchaseId: purchase.id, userId: space.initiatorId })).toBeNull();
  });
});

describe("extra reports after payment", () => {
  test("a full purchase also queues the enabled extra reports", async () => {
    deps = { ...deps, extras: { life: true, portrait: true } };

    await buyAndPay("full");

    expect(enqueue).toHaveBeenCalledWith({ kind: "full", resultId: anna.resultId });
    expect(enqueue).toHaveBeenCalledWith({ kind: "life", resultId: anna.resultId });
    expect(enqueue).toHaveBeenCalledWith({ kind: "portrait", resultId: anna.resultId });
  });

  test("each extra report follows its own flag", async () => {
    deps = { ...deps, extras: { portrait: true } };

    await buyAndPay("full");

    expect(enqueue.mock.calls.map(([job]) => job.kind)).toEqual(["full", "portrait"]);
  });

  test("with the flags off no extra job is queued: it would be finished as skipped and block the later one", async () => {
    await buyAndPay("full");

    expect(enqueue.mock.calls.map(([job]) => job.kind)).toEqual(["full"]);
  });

  test("a chapter purchase never queues extra reports", async () => {
    deps = { ...deps, extras: { life: true, portrait: true } };
    await buyAndPay("full");
    enqueue.mockClear();

    await buyAndPay("chapter_money");

    expect(enqueue.mock.calls.map(([job]) => job.kind)).toEqual(["chapter_money"]);
  });

  test("the waiting page does not wait for extra reports and does not requeue them", async () => {
    deps = { ...deps, extras: { life: true, portrait: true } };
    const purchase = await buyAndPay("full");
    enqueue.mockClear();

    const early = await getPurchaseView(deps, { purchaseId: purchase!.id, userId: anna.userId });
    expect(early?.ready).toBe(false);
    expect(enqueue.mock.calls.map(([job]) => job.kind)).toEqual(["full"]);

    await saveReport(db, { target: { resultId: anna.resultId }, kind: "full", sections: {}, source: "fallback" });
    enqueue.mockClear();

    const late = await getPurchaseView(deps, { purchaseId: purchase!.id, userId: anna.userId });
    expect(late?.ready).toBe(true);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("attachment solo report", () => {
  const sample = { testSlug: "attachment", answers: { an01: 4 }, scores: { anxiety: 75, avoidance: 25 }, typeKey: "anxious" };

  test("is bought for an own short result at 199 rubles and is ready right after payment", async () => {
    const { saveShortResult } = await import("@grani/db/testing");
    const short = await saveShortResult(db, { userId: anna.userId, ...sample });
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: short.id, email: EMAIL });
    expect(outcome.ok).toBe(true);
    const payment = store.get(paymentOf(outcome.ok ? outcome.url : ""))!;
    expect(payment.amountKopecks).toBe(19900);
    expect(await getPurchase(db, payment.purchaseId!)).toMatchObject({ product: "attachment_solo", shortResultId: short.id, resultId: null });

    gateway.complete(payment.id, "succeeded");
    await syncPayment(deps, payment.id);
    await syncPayment(deps, payment.id);
    expect(enqueue).not.toHaveBeenCalled();
    const view = await getPurchaseView(deps, { purchaseId: payment.purchaseId!, userId: anna.userId });
    expect(view).toMatchObject({ status: "succeeded", ready: true, reportUrl: `/short/${short.id}#report` });
    expect(await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: short.id, email: EMAIL })).toEqual({ ok: false, error: "not_available" });
  });

  test("reuses one open payment across retaken tests, so the user cannot be charged twice", async () => {
    const { saveShortResult } = await import("@grani/db/testing");
    const first = await saveShortResult(db, { userId: anna.userId, ...sample });
    const retaken = await saveShortResult(db, { userId: anna.userId, ...sample });
    const a = await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: first.id, email: EMAIL });
    const b = await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: retaken.id, email: EMAIL });
    expect(b).toEqual(a);
    expect(store.size).toBe(1);
  });

  test("is not sold again for a retaken test once the user has paid for it", async () => {
    const { saveShortResult } = await import("@grani/db/testing");
    const first = await saveShortResult(db, { userId: anna.userId, ...sample });
    await buyAndPay("attachment_solo", first.id);
    const retaken = await saveShortResult(db, { userId: anna.userId, ...sample });
    expect(await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: retaken.id, email: EMAIL })).toEqual({ ok: false, error: "not_available" });
  });

  test("is refused for someone else's short result and for a Big Five result id", async () => {
    const { saveShortResult } = await import("@grani/db/testing");
    const boris = await seedUserWithResult(db, { externalId: "boris" });
    const borisShort = await saveShortResult(db, { userId: boris.userId, ...sample });
    expect(await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: borisShort.id, email: EMAIL })).toEqual({ ok: false, error: "not_found" });
    expect(await startPurchase(deps, { userId: anna.userId, product: "attachment_solo", targetId: anna.resultId, email: EMAIL })).toEqual({ ok: false, error: "not_found" });
  });

  test("is free and immediately paid for the owner", async () => {
    const { saveShortResult } = await import("@grani/db/testing");
    const short = await saveShortResult(db, { userId: anna.userId, ...sample });
    const owner = { ...deps, isOwner: async () => true };
    const outcome = await startPurchase(owner, { userId: anna.userId, product: "attachment_solo", targetId: short.id, email: null });
    expect(outcome.ok).toBe(true);
    expect(store.size).toBe(0);
  });
});

describe("attachment pair report", () => {
  const sample = (typeKey: string) => ({ testSlug: "attachment", answers: { an01: 4 }, scores: { anxiety: 75, avoidance: 25 }, typeKey });

  async function shortPair() {
    const { saveShortResult, getOrCreateShortPairInvite, acceptShortPairInvite, seedUser } = await import("@grani/db/testing");
    const boris = await seedUser(db, { externalId: "boris" });
    const a = await saveShortResult(db, { userId: anna.userId, ...sample("anxious") });
    const b = await saveShortResult(db, { userId: boris, ...sample("avoidant") });
    const { token } = await getOrCreateShortPairInvite(db, { userId: anna.userId, shortResultId: a.id });
    const outcome = await acceptShortPairInvite(db, { token, partnerUserId: boris, partnerShortResultId: b.id, consentAt: NOW, consentVersion: "v1" });
    if (!outcome.ok) throw new Error(outcome.reason);
    return { pairId: outcome.pairId, boris, borisResult: b.id };
  }

  const amountOf = (outcome: Awaited<ReturnType<typeof startPurchase>>) => store.get(paymentOf(outcome.ok ? outcome.url : ""))?.amountKopecks;

  test("costs 349 rubles even if the client asks for the discounted product", async () => {
    const { pairId } = await shortPair();
    const outcome = await startPurchase(deps, { userId: anna.userId, product: "attachment_pair_discount", targetId: pairId, email: EMAIL });
    expect(amountOf(outcome)).toBe(34900);
    const payment = store.get(paymentOf(outcome.ok ? outcome.url : ""))!;
    expect(await getPurchase(db, payment.purchaseId!)).toMatchObject({ product: "attachment_pair", shortPairId: pairId });
  });

  test("costs 249 rubles for a payer who owns the solo report", async () => {
    const { pairId, boris, borisResult } = await shortPair();
    await buyAndPay("attachment_solo", borisResult, boris);
    const outcome = await startPurchase(deps, { userId: boris, product: "attachment_pair", targetId: pairId, email: EMAIL });
    expect(amountOf(outcome)).toBe(24900);
  });

  test("is not sold again once either member paid, and not to strangers", async () => {
    const { pairId, boris } = await shortPair();
    const paid = await buyAndPay("attachment_pair", pairId, boris);
    expect(paid?.status).toBe("succeeded");
    expect(await startPurchase(deps, { userId: anna.userId, product: "attachment_pair", targetId: pairId, email: EMAIL })).toEqual({ ok: false, error: "not_available" });
    const { seedUser } = await import("@grani/db/testing");
    const vera = await seedUser(db, { externalId: "vera" });
    expect(await startPurchase(deps, { userId: vera, product: "attachment_pair", targetId: pairId, email: EMAIL })).toEqual({ ok: false, error: "not_found" });
  });

  test("while one member's payment is open, the other cannot open a second one", async () => {
    const { pairId, boris } = await shortPair();
    expect((await startPurchase(deps, { userId: anna.userId, product: "attachment_pair", targetId: pairId, email: EMAIL })).ok).toBe(true);
    expect(await startPurchase(deps, { userId: boris, product: "attachment_pair", targetId: pairId, email: EMAIL })).toEqual({ ok: false, error: "partner_paying" });
  });

  test("the same payer gets the open payment back even after buying the solo report in between", async () => {
    const { pairId, boris, borisResult } = await shortPair();
    const first = await startPurchase(deps, { userId: boris, product: "attachment_pair", targetId: pairId, email: EMAIL });
    await buyAndPay("attachment_solo", borisResult, boris);
    const again = await startPurchase(deps, { userId: boris, product: "attachment_pair", targetId: pairId, email: EMAIL });
    expect(again).toEqual(first);
  });

  test("leads to the pair page and is ready right after payment, with nothing to generate", async () => {
    const { pairId } = await shortPair();
    const paid = await buyAndPay("attachment_pair", pairId);
    const view = await getPurchaseView(deps, { purchaseId: paid!.id, userId: anna.userId });
    expect(view).toMatchObject({ ready: true, reportUrl: `/short-pair/${pairId}` });
    expect(enqueue).not.toHaveBeenCalled();
  });
});
