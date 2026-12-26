"use client";

import { scoreShortTest, type Answers, type ShortTestScore } from "@grani/core";
import { getShortTest } from "@grani/content/short-tests";
import { useEffect, useState } from "react";
import { Questionnaire } from "@/components/Questionnaire";
import type { Goal } from "@/lib/analytics";
import { parseStoredShortAnswers, parseStoredShortResult, serializeShortResult, shortProgressStorageKey, shortResultStorageKey, shortResultView } from "@/lib/short-test-result";
import { ATTACHMENT_RESULT_CHANGE, TEMPERAMENT_STATE_CHANGE } from "./AttachmentHeroAction";
import { ShortTestResult } from "./ShortTestResult";
import styles from "./short-tests.module.css";

// Цели воронки по slug теста; новый тест добавляет сюда свою пару
const GOALS: Readonly<Record<string, { start: Goal; finish: Goal }>> = {
  attachment: { start: "attachment_start", finish: "attachment_finish" },
  temperament: { start: "temperament_start", finish: "temperament_finish" },
};

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Без хранилища результат просто не переживёт перезагрузку
  }
}

// invite — токен приглашения: тест проходит партнёр, после результата он идёт к общей карте
export function ShortTestRunner({ slug, invite }: { slug: string; invite?: string }) {
  const test = getShortTest(slug);
  if (!test) throw new Error(`Unknown short test ${slug}`);
  const [score, setScore] = useState<ShortTestScore | null>(null);
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [restored, setRestored] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [justCompleted, setJustCompleted] = useState(false);

  // Сохранённый результат читается после гидратации: на сервере localStorage нет
  useEffect(() => {
    const raw = read(shortResultStorageKey(test.slug));
    setScore(parseStoredShortResult(raw, test));
    setAnswers(parseStoredShortAnswers(raw, test));
    setRestored(true);
  }, [test]);

  function complete(given: Answers) {
    const answers = given;
    try {
      setScore(scoreShortTest(test!.scoring, answers));
      setAnswers(answers);
      setJustCompleted(true);
      write(shortResultStorageKey(test!.slug), serializeShortResult(test!.slug, answers, new Date()));
      if (test!.slug === "attachment") window.dispatchEvent(new CustomEvent(ATTACHMENT_RESULT_CHANGE, { detail: true }));
    } catch {
      // Испорченные ответы (подделанное хранилище) — начинаем заново
      write(shortProgressStorageKey(test!.slug), null);
      setAttempt((n) => n + 1);
    }
    if (test!.slug === "temperament") window.dispatchEvent(new Event(TEMPERAMENT_STATE_CHANGE));
    if (test!.slug !== "attachment" && test!.slug !== "temperament") window.scrollTo({ top: 0 });
  }

  function restart() {
    if (test!.slug === "attachment" || test!.slug === "temperament") write(shortProgressStorageKey(test!.slug), null);
    write(shortResultStorageKey(test!.slug), null);
    if (test!.slug === "attachment") window.dispatchEvent(new CustomEvent(ATTACHMENT_RESULT_CHANGE, { detail: false }));
    if (test!.slug === "temperament") window.dispatchEvent(new Event(TEMPERAMENT_STATE_CHANGE));
    setScore(null);
    setAnswers(null);
    setJustCompleted(false);
    setAttempt((n) => n + 1);
  }

  if (!restored) return <p className="muted" role="status">Загружаем тест…</p>;
  // Платный разбор: ответы уходят на сервер, гость сначала входит — после входа он попадает на /short/[id]
  async function openReport(intent: "report" | "pair"): Promise<string | null> {
    if (!answers) return "Не нашли ответы. Пройдите тест ещё раз.";
    try {
      const payload = JSON.stringify({ slug: test!.slug, answers, intent, ...(invite ? { invite } : {}) });
      const response = await fetch("/api/short-results", { method: "POST", headers: { "content-type": "application/json" }, body: payload });
      const reply = (await response.json()) as { ok: boolean; redirect?: string };
      if (reply.ok && reply.redirect) {
        window.location.assign(reply.redirect);
        return null;
      }
    } catch {
      // ниже — общий текст ошибки
    }
    return "Не получилось. Проверьте интернет и попробуйте ещё раз.";
  }

  if (score)
    return <ShortTestResult test={test} view={shortResultView(test, score)} onRestart={restart} onOpenReport={answers ? openReport : undefined} focusOnMount={justCompleted} partnerInvite={Boolean(invite)} />;

  const goals = GOALS[test.slug];
  return (
    <div className={styles.runner}>
      <p className={styles.intro}>{test.intro}</p>
      <Questionnaire
        key={attempt}
        items={test.items}
        storageKey={shortProgressStorageKey(test.slug)}
        onComplete={complete}
        submitLabel="Узнать результат"
        screenHeading="h2"
        {...(test.slug === "temperament" ? { onProgressChange: () => window.dispatchEvent(new Event(TEMPERAMENT_STATE_CHANGE)) } : {})}
        attachmentLayout={test.slug === "attachment"}
        temperamentLayout={test.slug === "temperament"}
        focusOnMount={(test.slug === "attachment" || test.slug === "temperament") && attempt > 0}
        {...(goals ? { startGoal: goals.start, finishGoal: goals.finish } : {})}
      />
    </div>
  );
}
