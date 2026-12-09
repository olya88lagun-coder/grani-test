"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ANALYTICS_READY_EVENT,
  analyticsHitPath,
  COOKIE_SETTINGS_EVENT,
  LOGIN_MARK,
  metrikaCounterId,
  notifyAnalyticsReady,
  reachGoal,
  readChoice,
  sanitizeReferrer,
  saveChoice,
  shouldLoadMetrika,
  type CookieChoice,
} from "@/lib/analytics";
import { flushPurchaseGoals } from "@/lib/purchase-analytics";

type YmWindow = Window & { ym?: ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number } };

function loadMetrika(counter: number): void {
  const w = window as YmWindow;
  if (w.ym) return;
  // Стандартная очередь Метрики: вызовы до загрузки tag.js сохраняются и выполняются после
  const ym = ((...args: unknown[]) => {
    (ym.a ??= []).push(args);
  }) as NonNullable<YmWindow["ym"]>;
  ym.l = Date.now();
  w.ym = ym;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://mc.yandex.ru/metrika/tag.js";
  script.onload = notifyAnalyticsReady;
  document.head.appendChild(script);
  // defer: просмотры отправляем сами, с очищенным адресом
  ym(counter, "init", { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: false, ecommerce: "dataLayer" });
}

function sendHit(pathname: string): void {
  const ym = (window as YmWindow).ym;
  if (!ym) return;
  const origin = window.location.origin;
  const counter = metrikaCounterId(origin);
  if (counter) ym(counter, "hit", `${origin}${analyticsHitPath(pathname, window.location.search)}`, { referer: sanitizeReferrer(document.referrer, origin) });
}

function takeLoginMark(): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get(LOGIN_MARK.param) !== LOGIN_MARK.value) return;
  reachGoal("login");
  url.searchParams.delete(LOGIN_MARK.param);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export function Analytics() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<CookieChoice | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    const saved = readChoice(window.localStorage);
    setChoice(saved);
    setOpen(saved === null);
    const reopen = () => setOpen(true);
    const flush = () => { void flushPurchaseGoals(); };
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    window.addEventListener(ANALYTICS_READY_EVENT, flush);
    window.addEventListener("online", flush);
    return () => {
      window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
      window.removeEventListener(ANALYTICS_READY_EVENT, flush);
      window.removeEventListener("online", flush);
    };
  }, []);

  useEffect(() => {
    const counter = metrikaCounterId(window.location.origin);
    if (loaded.current || counter === null || !shouldLoadMetrika(window.location.origin, window.localStorage)) return;
    loadMetrika(counter);
    loaded.current = true;
    void flushPurchaseGoals();
  }, []);

  useEffect(() => {
    if (choice === undefined) return;
    if (loaded.current) sendHit(pathname);
    if (loaded.current) void flushPurchaseGoals();
    takeLoginMark();
  }, [pathname, choice]);

  // Пока баннер открыт, он не должен закрывать кнопки внизу страницы
  useEffect(() => {
    document.body.classList.toggle("has-cookie-banner", open);
  }, [open]);

  function acknowledge() {
    // «all» оставляет прежние цели, которые ждут этот выбор. Сам счётчик от кнопки не зависит.
    saveChoice(window.localStorage, "all");
    setOpen(false);
    setChoice("all");
  }

  if (!open) return null;
  return (
    <div className="cookie-banner" data-band="night" role="dialog" aria-label="Cookie">
      <p>Мы используем cookie и Яндекс Метрику для аналитики</p>
      <div className="row cookie-banner__actions">
        <button type="button" className="button" onClick={acknowledge}>
          Понятно
        </button>
      </div>
    </div>
  );
}
