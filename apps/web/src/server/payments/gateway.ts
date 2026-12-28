export type GatewayStatus = "pending" | "waiting_for_capture" | "succeeded" | "canceled";
export type GatewayPayment = {
  id: string;
  status: GatewayStatus;
  paid: boolean;
  amountKopecks: number;
  purchaseId: string | null;
  confirmationUrl: string | null;
  // Без подтверждения валюты и режима выдавать доступ нельзя.
  test?: boolean | null;
  currency?: string | null;
};
export type CreatePaymentInput = { receiptEmail?: string; purchaseId: string; amountKopecks: number; description: string; returnUrl: string };
export type PaymentGateway = {
  readonly testMode?: boolean;
  createPayment(input: CreatePaymentInput): Promise<GatewayPayment>;
  getPayment(paymentId: string): Promise<GatewayPayment | null>;
};

export function matchesPurchase(gateway: PaymentGateway, payment: GatewayPayment, purchaseId: string, amountKopecks: number) {
  return payment.purchaseId === purchaseId && payment.amountKopecks === amountKopecks
    && Number.isSafeInteger(amountKopecks) && amountKopecks > 0
    && payment.currency === "RUB" && payment.test === (gateway.testMode === true)
    && (gateway.testMode === true || !payment.id.startsWith("fake-"));
}

const KOPECKS = 100;

export function kopecksToValue(kopecks: number): string {
  return (kopecks / KOPECKS).toFixed(2);
}

export function valueToKopecks(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * KOPECKS);
}
