import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { correspondenceAddress, DATA_RECIPIENTS, LEGAL_DATE, LEGAL_VERSIONS, LOGIN_CONSENT_RECIPIENTS, OFFER_VERSION, OPERATOR, OPERATOR_DETAILS, TOGETHER_REFUND_DAYS, TOGETHER_REFUND_WORKING_DAYS } from "./legal";

describe("legal", () => {
  it("has a 12-digit INN of the self-employed operator", () => {
    expect(OPERATOR.inn).toMatch(/^\d{12}$/);
  });

  it("names every service that receives personal data", () => {
    const names = DATA_RECIPIENTS.map((r) => r.name);
    for (const service of ["Timeweb", "ЮKassa", "ВКонтакте", "Яндекс.Метрика"]) expect(names.some((n) => n.includes(service)), service).toBe(true);
    // Вход через Telegram выключен: иностранных получателей быть не должно
    expect(names).not.toContain("Telegram");
    expect(names.some((n) => n.includes("DeepSeek") && n.includes("YandexGPT") && n.includes("GigaChat"))).toBe(true);
  });

  it("leaves Metrika out of the login consent and describes it in the privacy policy", () => {
    expect(LOGIN_CONSENT_RECIPIENTS.map((r) => r.name)).not.toContain("Яндекс.Метрика");
    expect(LOGIN_CONSENT_RECIPIENTS).toHaveLength(DATA_RECIPIENTS.length - 1);
    expect(DATA_RECIPIENTS.find((recipient) => recipient.name.includes("Метрика"))?.why).toBe("статистика посещений");
    const privacy = readFileSync(new URL("../app/privacy/page.tsx", import.meta.url), "utf8");
    const consent = readFileSync(new URL("../app/consent/page.tsx", import.meta.url), "utf8");
    expect(privacy).toMatch(/Яндекс\.Метрик/);
    expect(privacy).not.toContain("только с вашего согласия");
    expect(privacy).not.toContain("«Принять»");
    expect(consent).toContain("Яндекс.Метрика используется для аналитики посещений");
    expect(consent).not.toContain("согласие даётся отдельно");
  });

  it("uses the new document versions", () => {
    expect(LEGAL_VERSIONS).toEqual({ consent: "2026-11-v5", privacy: "2026-11-v5", offer: "2026-11-v5" });
    expect(OFFER_VERSION).toBe("2026-11-v5");
    expect(LEGAL_DATE).toBe("8 ноября 2026 года");
  });

  it("keeps every operator in the recipient list a named legal entity", () => {
    for (const recipient of DATA_RECIPIENTS) expect(recipient.name, recipient.name).toMatch(/^(ООО|ПАО|АО)/);
  });

  it("never prints unfilled placeholders or the old retention period on the legal pages", () => {
    for (const page of ["offer", "privacy", "consent"]) {
      const source = readFileSync(new URL(`../app/${page}/page.tsx`, import.meta.url), "utf8");
      expect(source, page).not.toMatch(/\[(адрес|номер)/i);
      expect(source, page).not.toContain("5 лет");
    }
  });

  it("keeps the postal address and the RKN number empty until the owner has them, so the pages omit those sentences", () => {
    expect(OPERATOR_DETAILS).toEqual({ address: null, rknNumber: null });
    expect(OPERATOR.nameDative).toBe("Лагутенковой Ольге Валентиновне");
  });

  it("names the e-mail as the correspondence address while there is no postal one, and the postal one once it exists", () => {
    expect(correspondenceAddress()).toBe(`электронная почта ${OPERATOR.email}`);
    expect(correspondenceAddress({ address: "г. Москва, а/я 1", rknNumber: null })).toBe("г. Москва, а/я 1");
  });

  it("states the Together refund terms in one place", () => {
    expect(TOGETHER_REFUND_DAYS).toBe(7);
    expect(TOGETHER_REFUND_WORKING_DAYS).toBe(10);
  });
});
