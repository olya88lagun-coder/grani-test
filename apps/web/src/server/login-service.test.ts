import { SELF_ITEMS } from "@grani/content";
import { createTestDb, getLatestResultId, getResultForOwner, getUser, type Database } from "@grani/db/testing";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { signPending, signShortPending, verifySession } from "./auth/tokens";
import { getShortTest } from "@grani/content/short-tests";
import type { AppEnv } from "./env";
import {
  completeLogin,
  finishVkLogin,
  getCurrentUser,
  giveConsent,
  startVkLogin,
  type LoginCookies,
  type LoginDeps,
} from "./login-service";
import { parseAnswers } from "./results-service";

const NOW = new Date("2026-09-17T12:00:00Z");
const ENV: AppEnv = {
  APP_URL: "https://grani-test.ru",
  DATABASE_URL: "postgres://unused",
  SESSION_SECRET: "s".repeat(40),
  VK_CLIENT_ID: "555",
  vkCommunity: null,
  payments: null,
  owner: null,
  together: { mode: "open", pilotCode: null, pilotLimit: 40 },
};
const NO_COOKIES: LoginCookies = { session: null, pending: null, consent: null };
const ANNA = { provider: "vk", externalId: "42", displayName: "Аня", gender: null } as const;

let db: Database;
let deps: LoginDeps;

const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

async function pendingToken(): Promise<string> {
  return signPending(parseAnswers(Object.fromEntries(SELF_ITEMS.map((item) => [item.id, 5])))!, ENV.SESSION_SECRET);
}

beforeEach(async () => {
  db = await createTestDb();
  deps = { db, env: ENV, now: () => NOW, fetchFn: vi.fn() };
});

describe("completeLogin", () => {
  test("returns a friends visitor to the right result section or questionnaire", async () => {
    const consent = await giveConsent(deps);
    const newcomer = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent }, false, false, true);
    expect(newcomer.ok && newcomer.redirectTo).toBe("/test?to=friends");
    const finished = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, pending: await pendingToken() }, false, false, true);
    expect(finished.ok && finished.redirectTo).toMatch(/^\/result\/[0-9a-f-]{36}#friends$/);
    const invited = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, pairInvite: "p".repeat(24) }, false, false, true);
    expect(invited.ok && invited.redirectTo).toBe(`/p/${"p".repeat(24)}`);
  });

  test("returns the compatibility visitor directly to the invite block or pair test", async () => {
    const consent = await giveConsent(deps);
    const newcomer = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent }, true);
    expect(newcomer.ok && newcomer.redirectTo).toBe("/test?to=pairs");
    const finished = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, pending: await pendingToken() }, true);
    expect(finished.ok && finished.redirectTo).toMatch(/^\/result\/[0-9a-f-]{36}#pairs$/);
    const invited = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, pairInvite: "p".repeat(24) }, true);
    expect(invited.ok && invited.redirectTo).toBe(`/p/${"p".repeat(24)}`);
  });

  test("returns a person to the together page they came from, keeping the old flow without it", async () => {
    const token = "t".repeat(24);
    const consent = await giveConsent(deps);

    const toSpace = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, together: "space" });
    const toInvite = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, together: `invite:${token}` });
    const tampered = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, together: "https://evil.example" });

    expect(toSpace.ok && toSpace.redirectTo).toBe("/together/start");
    expect(toInvite.ok && toInvite.redirectTo).toBe(`/together/invite/${token}`);
    expect(tampered.ok && tampered.redirectTo).toBe("/test");
  });

  test("a pair invite still wins over the together return, and pending answers are saved either way", async () => {
    const pairInvite = "p".repeat(24);

    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken(), pairInvite, together: "space" });

    expect(outcome.ok && outcome.redirectTo).toBe(`/p/${pairInvite}`);
  });

  test("returns a partner to the pair invite after login, still saving pending answers", async () => {
    const pairInvite = "p".repeat(24);

    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken(), pairInvite });

    expect(outcome.ok && outcome.redirectTo).toBe(`/p/${pairInvite}`);
    const userId = outcome.ok ? await verifySession(outcome.sessionToken, ENV.SESSION_SECRET) : null;
    expect(userId && (await getLatestResultId(db, userId))).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("does not create a user without consent and keeps the answers", async () => {
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, pending: await pendingToken() });

    expect(outcome).toEqual({ ok: false, error: "consent_required" });
  });

  test("creates a user with consent and sends them to the test when there are no answers", async () => {
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent: await giveConsent(deps) });

    expect(outcome.ok && outcome.redirectTo).toBe("/test");
    const userId = outcome.ok ? await verifySession(outcome.sessionToken, ENV.SESSION_SECRET) : null;
    expect(userId && (await getUser(db, userId))?.displayName).toBe("Аня");
  });

  test("saves pending answers and opens the new result", async () => {
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken() });

    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/result\/[0-9a-f-]{36}$/);
    const userId = outcome.ok ? await verifySession(outcome.sessionToken, ENV.SESSION_SECRET) : null;
    const resultId = outcome.ok ? outcome.redirectTo.split("/").at(-1)! : "";
    expect(userId && (await getResultForOwner(db, resultId, userId))?.typeCode).toBe("++++");
  });

  test("lets a returning user in without a new consent and opens the latest result", async () => {
    const first = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken() });

    const second = await completeLogin(deps, ANNA, NO_COOKIES);

    expect(second.ok && second.redirectTo).toBe(first.ok && first.redirectTo);
  });
});

describe("VK ID login", () => {
  test("carries pair intent through the signed VK state", async () => {
    const { redirectUrl, stateCookie } = await startVkLogin(deps, true);
    deps.fetchFn = vi.fn().mockResolvedValueOnce(jsonResponse({ access_token: "at" })).mockResolvedValueOnce(jsonResponse({ user: { user_id: 777, first_name: "Аня", sex: 1 } }));
    const outcome = await finishVkLogin(deps, { code: "code", deviceId: "device", state: new URL(redirectUrl).searchParams.get("state"), stateCookie, cookies: { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken() } });
    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/result\/[0-9a-f-]{36}#pairs$/);
  });

  test("carries report intent through the signed VK state", async () => {
    const { redirectUrl, stateCookie } = await startVkLogin(deps, false, true);
    deps.fetchFn = vi.fn().mockResolvedValueOnce(jsonResponse({ access_token: "at" })).mockResolvedValueOnce(jsonResponse({ user: { user_id: 777, first_name: "Аня", sex: 1 } }));
    const outcome = await finishVkLogin(deps, { code: "code", deviceId: "device", state: new URL(redirectUrl).searchParams.get("state"), stateCookie, cookies: { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken() } });
    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/result\/[0-9a-f-]{36}#report$/);
  });

  test("carries friends intent through signed VK state", async () => {
    const { redirectUrl, stateCookie } = await startVkLogin(deps, false, false, true);
    deps.fetchFn = vi.fn().mockResolvedValueOnce(jsonResponse({ access_token: "at" })).mockResolvedValueOnce(jsonResponse({ user: { user_id: 777, first_name: "Аня", sex: 1 } }));
    const outcome = await finishVkLogin(deps, { code: "code", deviceId: "device", state: new URL(redirectUrl).searchParams.get("state"), stateCookie, cookies: { ...NO_COOKIES, consent: await giveConsent(deps), pending: await pendingToken() } });
    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/result\/[0-9a-f-]{36}#friends$/);
  });

  test("round-trips state and creates a user with gender from VK", async () => {
    const { redirectUrl, stateCookie } = await startVkLogin(deps);
    const state = new URL(redirectUrl).searchParams.get("state");
    deps.fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: "at" }))
      .mockResolvedValueOnce(jsonResponse({ user: { user_id: 777, first_name: "Аня", sex: 1 } }));

    const outcome = await finishVkLogin(deps, {
      code: "code",
      deviceId: "device",
      state,
      stateCookie,
      cookies: { ...NO_COOKIES, consent: await giveConsent(deps) },
    });

    const userId = outcome.ok ? await verifySession(outcome.sessionToken, ENV.SESSION_SECRET) : null;
    expect(userId && (await getUser(db, userId))?.gender).toBe("female");
  });

  test("rejects a state that does not match the signed cookie", async () => {
    const { stateCookie } = await startVkLogin(deps);

    const outcome = await finishVkLogin(deps, { code: "c", deviceId: "d", state: "forged", stateCookie, cookies: NO_COOKIES });

    expect(outcome).toEqual({ ok: false, error: "vk_state_mismatch" });
  });

  test("reports missing callback parameters", async () => {
    expect(
      await finishVkLogin(deps, { code: null, deviceId: "d", state: "s", stateCookie: "x", cookies: NO_COOKIES }),
    ).toEqual({ ok: false, error: "vk_missing_params" });
  });
});

describe("getCurrentUser", () => {
  test("returns the signed-in user and null for anonymous or forged sessions", async () => {
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent: await giveConsent(deps) });
    const token = outcome.ok ? outcome.sessionToken : null;

    expect((await getCurrentUser(deps, token))?.displayName).toBe("Аня");
    expect(await getCurrentUser(deps, null)).toBeNull();
    expect(await getCurrentUser(deps, "forged")).toBeNull();
  });
});

describe("completeLogin with short test answers", () => {
  const attachment = getShortTest("attachment")!;
  const answers = Object.fromEntries(attachment.items.map((item) => [item.id, 4]));

  test("saves the short result and opens its page", async () => {
    const consent = await giveConsent(deps);
    const shortPending = await signShortPending({ slug: "attachment", answers }, ENV.SESSION_SECRET);
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, shortPending });
    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/short\/[0-9a-f-]{36}$/);
  });

  test("ignores tampered, foreign-test and incomplete answers and logs in as before", async () => {
    const consent = await giveConsent(deps);
    const foreign = await signShortPending({ slug: "nope", answers }, ENV.SESSION_SECRET);
    const incomplete = await signShortPending({ slug: "attachment", answers: { an01: 4 } }, ENV.SESSION_SECRET);
    for (const shortPending of ["garbage", foreign, incomplete]) {
      const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, shortPending });
      expect(outcome.ok && outcome.redirectTo).toBe("/test");
    }
  });

  test("a partner with an invite returns to the invite after login", async () => {
    const consent = await giveConsent(deps);
    const invite = "b".repeat(24);
    const shortPending = await signShortPending({ slug: "attachment", answers, invite }, ENV.SESSION_SECRET);
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, shortPending });
    expect(outcome.ok && outcome.redirectTo).toBe(`/sp/${invite}`);
  });

  test("someone inviting a partner lands on the invite block of the saved result", async () => {
    const consent = await giveConsent(deps);
    const shortPending = await signShortPending({ slug: "attachment", answers, intent: "pair" }, ENV.SESSION_SECRET);
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, shortPending });
    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/short\/[0-9a-f-]{36}#pair$/);
  });

  test("a report buyer lands directly at the report after login", async () => {
    const consent = await giveConsent(deps);
    const shortPending = await signShortPending({ slug: "attachment", answers, intent: "report" }, ENV.SESSION_SECRET);
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, shortPending });
    expect(outcome.ok && outcome.redirectTo).toMatch(/^\/short\/[0-9a-f-]{36}#report$/);
  });

  test("a pair invite still wins over short test answers", async () => {
    const consent = await giveConsent(deps);
    const shortPending = await signShortPending({ slug: "attachment", answers }, ENV.SESSION_SECRET);
    const outcome = await completeLogin(deps, ANNA, { ...NO_COOKIES, consent, shortPending, together: "space" });
    expect(outcome.ok && outcome.redirectTo).toBe("/together/start");
  });
});
