import { expect, test, vi } from "vitest";
import { attachPayment, createPurchase, createTestDb, getPurchase, listReceiptsToSend,
  markPurchaseSucceeded, seedUserWithResult } from "./testing";
import { syncAcceptedReceipt } from "./receipt-sync";

test("only the matching accepted receipt leaves the manual reminder list, once", async () => {
  const db = await createTestDb();
  const buyer = await seedUserWithResult(db, { externalId: "receipt-sync" });
  const email = "buyer@example.org";
  const buy = async (payment: string, date: string) => {
    const row = await createPurchase(db, { userId: buyer.userId, product: "full",
      target: { resultId: buyer.resultId }, amountKopecks: 29900, receiptEmail: email });
    await attachPayment(db, row.id, { paymentId: payment, confirmationUrl: "https://example.org" });
    await markPurchaseSucceeded(db, row.id, new Date(date));
    return row.id;
  };
  const order = await buy("pay-1", "2027-01-02T00:00:00Z");
  const old = await buy("pay-2", "2026-09-25T00:00:00Z");
  const data = { shop: "1474166", order, payment: "pay-1", email, product: "full",
    kopecks: 29900, receipt: "example", status: "auto", mail: "sent", cutoff: "2027-01-01T00:00:00+00:00" };
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2027, 0, 3));
  try {
    for (const patch of [{ order: old, payment: "pay-2" }, { receipt: "" }, { mail: "review" },
      { mail: "sending" }, { status: "pending" }, { shop: "1478165" }, { kopecks: 0 },
      { payment: "pay-2" }, { product: "pair", kopecks: 39900 }, { email: "other@example.org" },
      { cutoff: "2026-09-01T00:00:00Z" }, { payment: "fake-1" }]) {
      expect(await syncAcceptedReceipt(db, { ...data, ...patch })).toBe("REJECTED");
    }
    expect(await listReceiptsToSend(db)).toHaveLength(2);
    expect(await syncAcceptedReceipt(db, data)).toBe("APPLIED");
    const saved = await getPurchase(db, order);
    expect(saved).toMatchObject({ receiptEmail: null, receiptSentAt: expect.any(Date) });
    expect(await syncAcceptedReceipt(db, data)).toBe("ALREADY");
    expect((await getPurchase(db, order))?.receiptSentAt).toEqual(saved?.receiptSentAt);
    expect((await listReceiptsToSend(db)).map(r => r.id)).toEqual([old]);
  } finally {
    clock.mockRestore();
  }
});
