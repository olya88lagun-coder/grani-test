import { expect, test } from "vitest";
import { kopecksToValue, matchesPurchase, valueToKopecks } from "./gateway";

test("converts kopecks to the API amount and back", () => {
  expect(kopecksToValue(29900)).toBe("299.00");
  expect(kopecksToValue(9950)).toBe("99.50");
  expect(valueToKopecks("299.00")).toBe(29900);
  expect(valueToKopecks("99.5")).toBe(9950);
  expect(valueToKopecks("abc")).toBeNull();
  expect(valueToKopecks(299)).toBeNull();
});

test("live checkout requires a confirmed live RUB payment for this purchase", () => {
  const payment = {
    id: "pay-1", purchaseId: "order", amountKopecks: 29900, currency: "RUB",
    test: false, status: "succeeded" as const, paid: true, confirmationUrl: null,
  };
  const gateway = { testMode: false, createPayment: async () => payment, getPayment: async () => payment };
  expect(matchesPurchase(gateway, payment, "order", 29900)).toBe(true);
  for (const change of [{ test: true }, { test: null }, { id: "fake-1" }, { currency: "USD" }, { amountKopecks: 1 }]) {
    expect(matchesPurchase(gateway, { ...payment, ...change }, "order", 29900)).toBe(false);
  }
});
