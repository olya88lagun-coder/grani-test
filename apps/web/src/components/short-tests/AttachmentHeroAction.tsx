"use client";

import { getShortTest } from "@grani/content/short-tests";
import { useEffect, useState } from "react";
import { parseStoredShortResult, shortProgressStorageKey, shortResultStorageKey } from "@/lib/short-test-result";

import { reachGoal } from "@/lib/analytics";
import { answeredCount, parseStoredProgress } from "@/lib/test-progress";

export const TEMPERAMENT_STATE_CHANGE = "grani:temperament-state-change";
export const ATTACHMENT_RESULT_CHANGE = "grani:attachment-result-change";

export function AttachmentHeroAction({ className, anchor, slug = "attachment", path = "" }: { className: string; anchor: string; path?: string; slug?: "attachment" | "temperament" }) {
  const [hasResult, setHasResult] = useState(false);
  const [hasProgress, setHasProgress] = useState(false);
  useEffect(() => {
    const check = () => {
      try {
        const test = getShortTest(slug);
        setHasResult(Boolean(test && parseStoredShortResult(window.localStorage.getItem(shortResultStorageKey(slug)), test)));
        setHasProgress(Boolean(slug === "temperament" && test && answeredCount(test.items, parseStoredProgress(window.localStorage.getItem(shortProgressStorageKey(slug)), test.items)) > 0));
      } catch {
        setHasResult(false);
        setHasProgress(false);
      }
    };
    const changed = (event: Event) => setHasResult(Boolean((event as CustomEvent<boolean>).detail));
    check();
    window.addEventListener("storage", check);
    if (slug === "attachment") window.addEventListener(ATTACHMENT_RESULT_CHANGE, changed);
    else window.addEventListener(TEMPERAMENT_STATE_CHANGE, check);
    return () => {
      window.removeEventListener("storage", check);
      window.removeEventListener(ATTACHMENT_RESULT_CHANGE, changed);
      window.removeEventListener(TEMPERAMENT_STATE_CHANGE, check);
    };
  }, [slug]);

  return <a className={className} href={`${path}#${anchor}`} onClick={slug === "temperament" && path ? () => { reachGoal("temperament_guide_test_click"); } : undefined}>{hasResult ? "Посмотреть свой результат" : hasProgress ? "Продолжить тест" : "Пройти бесплатный тест"} <span aria-hidden="true">→</span></a>;
}
