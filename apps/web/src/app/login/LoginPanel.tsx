"use client";

import { useState } from "react";
import Link from "next/link";
import { reachGoal } from "@/lib/analytics";
import styles from "./login.module.css";

export function LoginPanel({ lead, pairIntent = false, reportIntent = false, friendsIntent = false, togetherIntent = false }: { lead: string; pairIntent?: boolean; reportIntent?: boolean; friendsIntent?: boolean; togetherIntent?: boolean }) {
  const [agreed, setAgreed] = useState(false);
  const [ready, setReady] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Согласие фиксируется на сервере до входа: VK ID не передаёт дополнительные параметры
  async function confirm() {
    setConfirming(true);
    setError(null);
    try {
      const response = await fetch("/api/consent", { method: "POST" });
      if (!response.ok) throw new Error(`consent ${response.status}`);
      setReady(true);
      reachGoal("login_consent");
    } catch {
      setError("Не получилось сохранить согласие. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className={styles.panelBody} aria-busy={confirming}>
      <p className={styles.lead}>{lead}</p>
      {togetherIntent && <p className={styles.togetherHint}>После входа вы вернётесь во «Вдвоём» (18+). Для начала тест и оплата не нужны.</p>}

      {!ready && (
        <>
          <label className={`choice ${styles.consent}`}>
            <input type="checkbox" checked={agreed} disabled={confirming} onChange={(event) => setAgreed(event.target.checked)} />
            <span>
              Мне есть 14 лет. Я соглашаюсь на <Link href="/consent">обработку персональных данных</Link> в соответствии с{" "}
              <Link href="/privacy">политикой</Link>
            </span>
          </label>
          <button type="button" className={`button button--block ${styles.action}`} disabled={!agreed || confirming} onClick={confirm}>
            {confirming ? "Сохраняем…" : togetherIntent ? "Продолжить к VK ID" : "Продолжить"}
          </button>
        </>
      )}

      {ready && (
        <a className={`button button--block ${styles.action}`} href={pairIntent ? "/api/auth/vk/start?to=pairs" : reportIntent ? "/api/auth/vk/start?to=report" : friendsIntent ? "/api/auth/vk/start?to=friends" : "/api/auth/vk/start"} onClick={() => { reachGoal("login_start"); if (pairIntent) reachGoal("pair_login_start"); if (reportIntent) reachGoal("big_five_report_login_start"); }}>
          Войти через VK ID
        </a>
      )}

      {error && (
        <p className={`error ${styles.error}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
