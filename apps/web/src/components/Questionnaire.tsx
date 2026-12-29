"use client";

import type { Answer, Answers, ItemKey } from "@grani/core";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TestCrystalProgress } from "@/components/TestCrystalProgress";
import { type Goal, progressGoalsCrossed, reachGoal } from "@/lib/analytics";

import {
  ANSWER_LABELS,
  FRIEND_ANSWER_LABELS,
  ANSWER_VALUES,
  PAGE_SIZE,
  answeredCount,
  firstIncompletePage,
  isComplete,
  isPageComplete,
  pageCount,
  pageItems,
  parseStoredProgress,
  STORAGE_UNAVAILABLE_NOTICE,
  submitErrorMessage,
  withAnswer,
} from "@/lib/test-progress";

type Item = { id: string; text: string };

type QuestionnaireBase = {
  items: readonly Item[];
  storageKey: string;
  submitLabel: string;
  pageSize?: number;
  startGoal?: Goal;
  finishGoal?: Goal;
  pairIntent?: boolean;
  // Цели 25/50/75% — только для своего теста, не для анкеты друзей
  trackProgress?: boolean;
  autoScroll?: boolean;
  // Ключи нужны визуальному превью Big Five. Остальные анкеты используют полосу.
  crystalKeys?: readonly ItemKey[];
  // На странице со своим H1 (короткие тесты) заголовок экрана — h2
  screenHeading?: "h1" | "h2";
  // Режимы коротких тестов с закреплённым прогрессом и фокусом при навигации.
  attachmentLayout?: boolean;
  temperamentLayout?: boolean;
  friendsLayout?: boolean;
  focusOnMount?: boolean;
  onProgressChange?: () => void;
};

// Либо ответы уходят на сервер, либо результат считает сам вызывающий (короткие тесты, без сервера).
// onPendingResult — гостевой Big Five: сервер вернул pending и cookie, остаёмся на странице теста
export type QuestionnaireProps = QuestionnaireBase & (
  | { submitUrl: string; onPendingResult?: (answers: Answers) => void; onComplete?: never }
  | { onComplete: (answers: Answers) => void; submitUrl?: never; onPendingResult?: never }
);

// Первый ответ на вопрос мягко подводит к следующему на экране; при reduced-motion страница не двигается сама
function revealNext(id: string) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const next = document.querySelector(`[data-item="${CSS.escape(id)}"]`)?.nextElementSibling;
  if (!(next instanceof HTMLFieldSetElement)) return;
  window.setTimeout(() => next.scrollIntoView({ behavior: "smooth", block: "center" }), 220);
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// false — браузер не дал сохранить: вопросы проходятся, но прогресс не переживёт перезагрузку, и человеку об этом нужно сказать
function writeStorage(key: string, value: string | null): boolean {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function Questionnaire({ items, storageKey, submitUrl, onComplete, onPendingResult, submitLabel, pageSize = PAGE_SIZE, startGoal, finishGoal, pairIntent = false, trackProgress = false, autoScroll = true, crystalKeys, screenHeading = "h1", attachmentLayout = false, temperamentLayout = false, friendsLayout = false, focusOnMount = false, onProgressChange }: QuestionnaireProps) {
  const router = useRouter();
  const bigFive = crystalKeys !== undefined;
  const shortTestGuided = attachmentLayout || temperamentLayout || friendsLayout;
  const guided = bigFive || shortTestGuided;
  const [answers, setAnswers] = useState<Answers>({});
  const [page, setPage] = useState(0);
  const [restored, setRestored] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageFailed, setStorageFailed] = useState(false);
  // Состояние обновляется после отрисовки, поэтому второй быстрый щелчок успевает пройти: отправку закрывает ref
  const sendingRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigationRef = useRef<HTMLDivElement>(null);
  const revealTimer = useRef<number | undefined>(undefined);

  function focusShortTestScreen() {
    rootRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }

  useEffect(() => () => window.clearTimeout(revealTimer.current), []);
  useEffect(() => {
    if (shortTestGuided && restored && focusOnMount) focusShortTestScreen();
  }, [shortTestGuided, restored, focusOnMount]);

  useEffect(() => {
    if ((bigFive || friendsLayout) && error) errorRef.current?.scrollIntoView({ block: "center" });
  }, [bigFive, friendsLayout, error]);

  // localStorage есть только в браузере, поэтому прогресс восстанавливается после гидратации
  useEffect(() => {
    if (guided) {
      try { window.localStorage.getItem(storageKey); } catch { setStorageFailed(true); }
    }
    const saved = parseStoredProgress(readStorage(storageKey), items);
    setAnswers(saved);
    setResumed(guided && answeredCount(items, saved) > 0);
    setPage(firstIncompletePage(items, saved, pageSize));
    setRestored(true);
  }, [items, storageKey, pageSize, guided]);

  const pages = pageCount(items.length, pageSize);
  const isLastPage = page === pages - 1;
  const done = answeredCount(items, answers);
  const currentItems = pageItems(items, page, pageSize);
  const screenAnswered = answeredCount(currentItems, answers);
  const screenRemaining = currentItems.length - screenAnswered;
  const firstMissingIndex = currentItems.findIndex((item) => answers[item.id] === undefined);
  const missingItem = firstMissingIndex >= 0 ? currentItems[firstMissingIndex] : undefined;

  function focusQuestion(id: string) {
    window.clearTimeout(revealTimer.current);
    const card = rootRef.current?.querySelector<HTMLFieldSetElement>(`[data-item="${CSS.escape(id)}"]`);
    card?.scrollIntoView({ block: "start", behavior: "instant" });
    card?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  }

  function choose(id: string, value: Answer) {
    // Начало — первый ответ в пустом тесте; восстановленный прогресс не считается новым началом
    const before = answeredCount(items, answers);
    if (startGoal && before === 0) reachGoal(startGoal);
    if (pairIntent && before === 0) reachGoal("pair_test_start");
    const next = withAnswer(answers, id, value);
    if (trackProgress) for (const goal of progressGoalsCrossed(before, answeredCount(items, next), items.length)) reachGoal(goal);
    setAnswers(next);
    setResumed(false);
    setStorageFailed(!writeStorage(storageKey, JSON.stringify(next)));
    onProgressChange?.();
    if (guided) window.clearTimeout(revealTimer.current);
    if (autoScroll && answers[id] === undefined) {
      if (bigFive) {
        // Не двигаем экран при исправлении ответа; не отбираем фокус и учитываем reduced motion.
        if (window.matchMedia("(max-width: 640px) and (pointer: coarse)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          const index = currentItems.findIndex((item) => item.id === id);
          const following = currentItems.slice(index + 1).find((item) => next[item.id] === undefined);
          const target = following && rootRef.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(following.id)}"]`);
          if (target) revealTimer.current = window.setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
        }
      } else if (shortTestGuided) {
        // На сенсорном экране мягко подводим к следующему вопросу, не отбирая фокус.
        if (window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          const nextCard = rootRef.current?.querySelector(`[data-item="${CSS.escape(id)}"]`)?.nextElementSibling;
          const nextTarget = nextCard instanceof HTMLFieldSetElement ? nextCard : isPageComplete(items, next, page, pageSize) ? navigationRef.current : null;
          if (nextTarget) revealTimer.current = window.setTimeout(() => nextTarget.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
        }
      } else revealNext(id);
    }
  }

  function goTo(nextPage: number) {
    setPage(nextPage);
    setError(null);
    setResumed(false);
    if (shortTestGuided) {
      window.clearTimeout(revealTimer.current);
      requestAnimationFrame(focusShortTestScreen);
      return;
    }
    if (bigFive) {
      window.clearTimeout(revealTimer.current);
      // На следующих экранах начинаем с прогресса, а не с вступления и шапки.
      requestAnimationFrame(focusShortTestScreen);
    } else {
      window.scrollTo({ top: 0 });
      headingRef.current?.focus();
    }
  }

  async function submit() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    if (onComplete) {
      writeStorage(storageKey, null);
      if (finishGoal) reachGoal(finishGoal);
      if (pairIntent) reachGoal("pair_test_finish");
      onComplete(answers);
      sendingRef.current = false;
      setSending(false);
      return;
    }
    try {
      const response = await fetch(submitUrl!, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const body = (await response.json()) as { ok: boolean; redirect?: string; pending?: boolean; error?: string };
      // При повторном запросе сервер подтверждает уже сохранённый ответ, не считая его заново.
      if (friendsLayout && body.error === "already_answered" && body.redirect) {
        writeStorage(storageKey, null);
        router.replace(body.redirect);
        return;
      }
      if (body.ok && body.redirect) {
        writeStorage(storageKey, null);
        if (finishGoal) reachGoal(finishGoal);
        if (pairIntent) reachGoal("pair_test_finish");
        router.push(body.redirect);
        return;
      }
      if (body.ok && body.pending) {
        writeStorage(storageKey, null);
        if (finishGoal) reachGoal(finishGoal);
        if (pairIntent) reachGoal("pair_test_finish");
        if (onPendingResult) {
          onPendingResult(answers);
          sendingRef.current = false;
          setSending(false);
          return;
        }
        router.push("/login");
        return;
      }
      setError(submitErrorMessage(body.error));
    } catch {
      setError(submitErrorMessage(undefined));
    }
    sendingRef.current = false;
    setSending(false);
  }

  const ScreenHeading = screenHeading;

  if (!restored) return <p className="muted questionnaire__loading" role="status">Загружаем вопросы…</p>;

  return (
    <div className="stack questionnaire" ref={rootRef} data-big-five={bigFive ? "true" : undefined} data-attachment={attachmentLayout ? "true" : undefined} data-short-test-guided={shortTestGuided ? "true" : undefined} data-temperament={temperamentLayout ? "true" : undefined} data-friends-questionnaire={friendsLayout ? "true" : undefined} aria-busy={sending || !restored}>
      {crystalKeys ? <TestCrystalProgress items={crystalKeys} answers={answers} done={done} /> : <div className="progress">
        <div className="progress__head">
          <span className="muted">
            Ответов: {done} из {items.length}
          </span>
          {shortTestGuided && <strong className="questionnaire__remaining">{done === items.length ? "Все ответы даны" : `Осталось: ${items.length - done}`}</strong>}
        </div>
        <div className="progress__bar" role="progressbar" aria-label="Прогресс ответов" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
          <span style={{ transform: `scaleX(${done / items.length})` }} />
        </div>
      </div>}

      <ScreenHeading className="eyebrow questionnaire__screen" ref={headingRef} tabIndex={-1}>
        Экран {page + 1} из {pages}
      </ScreenHeading>

      {guided && (
        <div className="questionnaire__screen-meta">
          <p>Вопросы {page * pageSize + 1}–{page * pageSize + currentItems.length} из {items.length}</p>
          {restored && !storageFailed && <p>{resumed ? "Продолжаем с сохранённого места" : done > 0 ? "Ответы сохранены в этом браузере" : "Ответы сохраняются в этом браузере"}</p>}
        </div>
      )}

      {currentItems.map((item, index) => (
        <fieldset key={item.id} className="card question-card" disabled={!restored || (guided && sending)} data-item={item.id} data-answered={guided && answers[item.id] !== undefined ? "true" : undefined}>
          <legend className="question">
            {guided && <span className="questionnaire__number">Вопрос {page * pageSize + index + 1}{answers[item.id] !== undefined && <span className="questionnaire__answered"> · Ответ дан</span>}</span>}
            {item.text}
          </legend>
          <div className="choices">
            {ANSWER_VALUES.map((value) => (
              <label key={value} className="choice">
                <input
                  type="radio"
                  name={item.id}
                  value={value}
                  checked={answers[item.id] === value}
                  onChange={() => choose(item.id, value)}
                />
                {(friendsLayout ? FRIEND_ANSWER_LABELS : ANSWER_LABELS)[value]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {storageFailed && (
        <p className="muted questionnaire__notice" role="status">
          {STORAGE_UNAVAILABLE_NOTICE}
        </p>
      )}

      {error && (
        <p className="error questionnaire__error" role="alert" ref={errorRef}>
          {error}
        </p>
      )}

      <div className="row questionnaire__navigation" ref={navigationRef}>
        {guided && <p className="questionnaire__navigation-status" aria-live="polite">{!restored ? "Загружаем ответы…" : screenRemaining > 0 ? (bigFive ? `Экран: ${screenAnswered} из ${currentItems.length}` : `На этом экране: ${screenAnswered} из ${currentItems.length} ответов`) : isLastPage && !isComplete(items, answers) ? "Проверь предыдущие экраны" : isLastPage ? (friendsLayout ? "Можно отправить ответы" : "Можно узнать результат") : "Можно переходить дальше"}</p>}
        {bigFive && <span className="questionnaire__total">Всего {done} из {items.length}</span>}
        {page > 0 && (
          <button type="button" className="button button--ghost" disabled={guided && sending} onClick={() => goTo(page - 1)}>
            Назад
          </button>
        )}
        {bigFive && missingItem ? (
          <button type="button" className="button" disabled={!restored || sending} onClick={() => focusQuestion(missingItem.id)}>
            К вопросу {page * pageSize + firstMissingIndex + 1}
          </button>
        ) : isLastPage ? (
          <button type="button" className="button" disabled={!restored || !isComplete(items, answers) || sending} onClick={submit}>
            {sending ? "Отправляем…" : submitLabel}
          </button>
        ) : (
          <button type="button" className="button" disabled={!restored || !isPageComplete(items, answers, page, pageSize)} onClick={() => goTo(page + 1)}>
            Дальше
          </button>
        )}
      </div>
    </div>
  );
}
