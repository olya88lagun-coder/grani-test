import { describe, expect, test } from "vitest";
import { LOGIN_INTRO, pickLoginContext } from "./login-context";

const NONE = { pairInvite: false, together: false, pendingResult: false };

describe("pickLoginContext", () => {
  test("is the plain entrance when nothing is confirmed", () => {
    expect(pickLoginContext(NONE)).toBe("default");
  });

  test("a confirmed pending result gives the result intro", () => {
    expect(pickLoginContext({ ...NONE, pendingResult: true })).toBe("result");
  });

  test("follows the same priority as the return after sign-in: pair invite, then Together, then the result", () => {
    expect(pickLoginContext({ pairInvite: true, together: true, pendingResult: true })).toBe("pair");
    expect(pickLoginContext({ pairInvite: false, together: true, pendingResult: true })).toBe("together");
    expect(pickLoginContext({ pairInvite: true, together: false, pendingResult: true })).toBe("pair");
    expect(pickLoginContext({ pairInvite: false, together: true, pendingResult: false })).toBe("together");
  });
});

describe("LOGIN_INTRO", () => {
  test("has the approved intro for each context", () => {
    expect(LOGIN_INTRO.default).toEqual({ title: "Войди в «Грани»", lead: "Здесь можно вернуться к своему результату и продолжить знакомство с собой" });
    expect(LOGIN_INTRO.result).toEqual({ title: "Сохраним твой результат", lead: "Войди, чтобы сохранить результат, поделиться карточкой для сторис, позвать друзей или купить разбор" });
    expect(LOGIN_INTRO.pair).toEqual({ title: "Продолжим сравнение", lead: "Войди, чтобы продолжить сравнение ваших результатов" });
    expect(LOGIN_INTRO.together).toEqual({ title: "Продолжим во «Вдвоём»", lead: "Войдите через VK ID в свой аккаунт, чтобы создать пространство для двоих или принять приглашение партнёра." });
  });

  test("never promises a ready result or saved answers", () => {
    for (const [context, intro] of Object.entries(LOGIN_INTRO)) {
      expect(`${intro.title} ${intro.lead}`, context).not.toMatch(/результат (готов|посчитан)|ответы сохранены|сохранён/i);
    }
  });
});

describe("short test login context", () => {
  test("is chosen after pair and together, before the Big Five result", () => {
    expect(pickLoginContext({ pairInvite: false, together: false, pendingResult: true, shortResult: true })).toBe("short");
    expect(pickLoginContext({ pairInvite: false, together: true, pendingResult: false, shortResult: true })).toBe("together");
    expect(LOGIN_INTRO.short.lead).toContain("разбор");
  });
});

describe("short test pair login contexts", () => {
  test("a partner from an invite and an inviter get their own intro", () => {
    expect(pickLoginContext({ pairInvite: false, together: false, pendingResult: false, shortResult: true, shortKind: "invite" })).toBe("short_pair");
    expect(pickLoginContext({ pairInvite: false, together: false, pendingResult: false, shortResult: true, shortKind: "pair" })).toBe("short_invite");
    expect(LOGIN_INTRO.short_pair.title).toBe("Откроем карту пары");
    expect(LOGIN_INTRO.short_invite.title).toBe("Позовём партнёра");
  });
});
