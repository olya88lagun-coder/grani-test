"use client";

import { getShortTest } from "@grani/content/short-tests";
import { useEffect, useState } from "react";
import { parseStoredShortResult, shortResultStorageKey } from "@/lib/short-test-result";

export const ATTACHMENT_RESULT_CHANGE = "grani:attachment-result-change";

export function AttachmentHeroAction({ className, anchor }: { className: string; anchor: string }) {
  const [hasResult, setHasResult] = useState(false);
  useEffect(() => {
    const check = () => {
      try {
        const test = getShortTest("attachment");
        setHasResult(Boolean(test && parseStoredShortResult(window.localStorage.getItem(shortResultStorageKey("attachment")), test)));
      } catch {
        setHasResult(false);
      }
    };
    const changed = (event: Event) => setHasResult(Boolean((event as CustomEvent<boolean>).detail));
    check();
    window.addEventListener("storage", check);
    window.addEventListener(ATTACHMENT_RESULT_CHANGE, changed);
    return () => {
      window.removeEventListener("storage", check);
      window.removeEventListener(ATTACHMENT_RESULT_CHANGE, changed);
    };
  }, []);

  return <a className={className} href={`#${anchor}`}>{hasResult ? "Посмотреть свой результат" : "Пройти бесплатный тест"} <span aria-hidden="true">→</span></a>;
}
