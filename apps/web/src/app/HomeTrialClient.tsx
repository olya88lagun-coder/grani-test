"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HomeTrial, type TrialAnswer } from "./HomeTrial";
import { GUEST_BIG_FIVE_RESULT_KEY, parseStoredGuestBigFiveResult } from "@/lib/guest-big-five-result";
import styles from "./home-trial.module.css";
import { reachGoal } from "@/lib/analytics";
import { mergeTrialAnswer, STORAGE_KEY } from "@/lib/test-progress";

type Props = { item: { id: string; text: string }; continueHref: string; remaining: number };

function hasGuestResult(): boolean {
  try {
    return parseStoredGuestBigFiveResult(window.localStorage.getItem(GUEST_BIG_FIVE_RESULT_KEY)) !== null;
  } catch {
    return false;
  }
}

// Ответ остаётся в браузере: кладём его в черновик полного теста, на сервер ничего не уходит
async function carryOver({ itemId, value }: TrialAnswer): Promise<void> {
  // /test покажет сохранённый результат. Не создаём новый черновик и не считаем ложный старт.
  if (hasGuestResult()) return;
  const { raw, started } = mergeTrialAnswer(window.localStorage.getItem(STORAGE_KEY), itemId, value);
  window.localStorage.setItem(STORAGE_KEY, raw);
  // Тест откроется уже с одним ответом, и его собственный старт не сработает
  if (started) reachGoal("test_start");
  reachGoal("fx_trial_handoff");
}

export function HomeTrialClient(props: Props) {
  const [completed, setCompleted] = useState(false);
  useEffect(() => { setCompleted(hasGuestResult()); }, []);

  if (completed) {
    return (
      <section className={styles.section} data-band="night" aria-labelledby="home-trial-title">
        <div className={`${styles.panel} ${styles.returnPanel}`}>
          <div className={styles.intro}>
            <h2 id="home-trial-title">Твой результат уже открыт</h2>
            <p>Вернись к своему типу и пяти шкалам. Если хочешь пройти тест заново, это можно сделать на странице результата.</p>
          </div>
          <div className={styles.action}>
            <Link href={props.continueHref} className="button">Посмотреть свой результат <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>
    );
  }

  return <HomeTrial {...props} onContinue={carryOver} />;
}
