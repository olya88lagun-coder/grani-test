import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ANALYTICS_READY_EVENT, METRIKA_ID } from "@/lib/analytics";
import { GoalOnView } from "./GoalOnView";

const hooks = vi.hoisted(() => ({ effects: [] as Array<() => void | (() => void)> }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useEffect: (callback: () => void | (() => void)) => { hooks.effects.push(callback); },
}));
beforeEach(() => { hooks.effects.length = 0; });
afterEach(() => vi.unstubAllGlobals());

test("late SDK receives result_view once without repeating the server funnel", () => {
  const win = Object.assign(new EventTarget(), {
    location: { origin: "https://grani-test.ru" }, navigator: { sendBeacon: vi.fn() },
    ym: undefined as ReturnType<typeof vi.fn> | undefined,
  });
  vi.stubGlobal("window", win);
  renderToStaticMarkup(<GoalOnView goal="result_view" />);
  const cleanup = hooks.effects[0]!();
  expect(win.navigator.sendBeacon).not.toHaveBeenCalled();
  win.ym = vi.fn();
  win.dispatchEvent(new Event(ANALYTICS_READY_EVENT));
  win.dispatchEvent(new Event(ANALYTICS_READY_EVENT));
  expect(win.ym).toHaveBeenCalledExactlyOnceWith(METRIKA_ID, "reachGoal", "result_view", undefined);
  expect(win.navigator.sendBeacon).not.toHaveBeenCalled();
  if (cleanup) cleanup();
});

test("unmounted result does not emit when consent and SDK arrive later", () => {
  const win = Object.assign(new EventTarget(), {
    location: { origin: "https://grani-test.ru" }, navigator: { sendBeacon: vi.fn() },
    ym: undefined as ReturnType<typeof vi.fn> | undefined,
  });
  vi.stubGlobal("window", win);
  renderToStaticMarkup(<GoalOnView goal="result_view" />);
  const cleanup = hooks.effects[0]!();
  if (cleanup) cleanup();
  win.ym = vi.fn(); win.dispatchEvent(new Event(ANALYTICS_READY_EVENT));
  expect(win.ym).not.toHaveBeenCalled();
});

test("repeated effects do not count an internal funnel step twice", () => {
  const win = Object.assign(new EventTarget(), {
    location: { origin: "https://grani-test.ru" }, navigator: { sendBeacon: vi.fn() }, ym: vi.fn(),
  });
  vi.stubGlobal("window", win);
  renderToStaticMarkup(<GoalOnView goal="test_start" />);
  const effect = hooks.effects[0]!;
  const cleanup = effect(); if (cleanup) cleanup();
  const secondCleanup = effect(); if (secondCleanup) secondCleanup();
  expect(win.navigator.sendBeacon).toHaveBeenCalledExactlyOnceWith("/api/funnel", "test_start");
  expect(win.ym).toHaveBeenCalledTimes(1);
});
