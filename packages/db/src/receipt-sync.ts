import { PRODUCT_PRICES, TOGETHER_PRICE_KOPECKS, type PurchaseProduct } from "@grani/core";
import { and, eq, gte, isNotNull, isNull } from "drizzle-orm";
import { purchases } from "./schema";
import type { Database } from "./types";
import { isUuid } from "./uuid";

const prices: Record<PurchaseProduct, number> = { ...PRODUCT_PRICES, together_30d: TOGETHER_PRICE_KOPECKS };

// The trusted local host derives this evidence from the reserved pilot and the SMTP journal.
export async function syncAcceptedReceipt(db: Database, input: unknown) {
  if (!input || typeof input !== "object") return "REJECTED";
  const p = input as Record<string, unknown>;
  const { order, payment, email, product, cutoff } = p;
  if (
    p.shop !== "1474166" || p.mail !== "sent" || p.status !== "auto" ||
    typeof p.receipt !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(p.receipt) ||
    typeof order !== "string" || !isUuid(order) ||
    typeof payment !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(payment) || payment.startsWith("fake-") ||
    typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof product !== "string" || !Object.hasOwn(prices, product) ||
    typeof cutoff !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(cutoff)
  ) return "REJECTED";

  const start = new Date(cutoff);
  const key = product as PurchaseProduct;
  if (!Number.isFinite(start.getTime()) || start.getTime() < Date.UTC(2026, 11, 29) ||
      start.getTime() > Date.now() || prices[key] !== p.kopecks) return "REJECTED";

  const target = and(
    eq(purchases.id, order), eq(purchases.yookassaPaymentId, payment),
    eq(purchases.product, key), eq(purchases.amountKopecks, prices[key]),
    eq(purchases.status, "succeeded"), gte(purchases.paidAt, start),
  );
  // A single conditional UPDATE also protects against concurrent manual completion/refunds.
  const changed = await db.update(purchases)
    .set({ receiptSentAt: new Date(), receiptEmail: null })
    .where(and(target, eq(purchases.receiptEmail, email), isNull(purchases.receiptSentAt)))
    .returning({ id: purchases.id });
  if (changed.length === 1) return "APPLIED";
  const existing = await db.select({ id: purchases.id }).from(purchases)
    .where(and(target, isNotNull(purchases.receiptSentAt))).limit(1);
  return existing.length ? "ALREADY" : "REJECTED";
}
