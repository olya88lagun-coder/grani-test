"use client";

import { MIN_FRIENDS } from "@grani/core";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { reachGoal } from "@/lib/analytics";
import { FRIEND_INVITE_TEXT, friendInviteMessage, remainingFriendsLabel } from "@/lib/friends-invitation";
import styles from "./friends-invitation.module.css";

export function FriendsInvitation({ resultId, initialUrl, count, ready = false }: {
  resultId: string; initialUrl: string | null; count: number; ready?: boolean;
}) {
  const router = useRouter();
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const url = initialUrl ?? createdUrl;
  const [loading, setLoading] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const field = useRef<HTMLTextAreaElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const refreshStarted = useRef(false);

  useEffect(() => { setCanShare(typeof navigator.share === "function"); }, []);
  useEffect(() => {
    if (refreshing || !refreshStarted.current) return;
    refreshStarted.current = false;
    setStatus("Ответы обновлены. Всего ответов: " + count + ".");
  }, [refreshing, count]);
  const remaining = Math.max(0, MIN_FRIENDS - count);

  async function create() {
    setLoading(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch("/api/invites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resultId }) });
      const data = await response.json() as { ok?: boolean; url?: string };
      if (!response.ok || !data.ok || !data.url) {
        setError(response.status === 401 ? "Время входа истекло. Войди снова, чтобы получить ссылку." : response.status === 429 ? "Слишком много запросов. Попробуй немного позже." : "Не удалось получить ссылку. Попробуй ещё раз.");
        return;
      }
      setCreatedUrl(data.url);
      reachGoal("friends_invite_created");
      setStatus("Ссылка готова. Отправь её друзьям.");
    } catch {
      setError("Не удалось получить ссылку. Проверь интернет и попробуй ещё раз.");
    } finally { setLoading(false); }
  }

  async function copy(kind: "message" | "url") {
    if (!url) return;
    setError("");
    setStatus("");
    try {
      await navigator.clipboard.writeText(kind === "message" ? friendInviteMessage(url) : url);
      setStatus(kind === "message" ? "Приглашение скопировано. Вставь его в чат с другом." : "Ссылка скопирована.");
      reachGoal("invite_shared");
    } catch {
      const target = kind === "message" ? messageField.current : field.current;
      target?.focus();
      target?.select();
      setError("Автокопирование недоступно. Скопируй выделенный текст вручную.");
    }
  }

  async function share() {
    if (!url) return;
    setError("");
    setStatus("");
    try {
      await navigator.share({ title: "Как меня видят друзья", text: FRIEND_INVITE_TEXT, url });
      setStatus("Приглашение передано в меню отправки.");
      reachGoal("invite_shared");
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError("Не удалось открыть меню отправки. Скопируй приглашение и отправь вручную.");
    }
  }

  return (
    <div className={styles.panel} data-friends-invitation>
      {!ready && <div className={styles.progress}>
        <div className={styles.progressHead}><strong>Ответили {Math.min(count, MIN_FRIENDS)} из {MIN_FRIENDS}</strong><span>{remainingFriendsLabel(remaining)}</span></div>
        <div className={styles.slots} role="progressbar" aria-label="Ответы друзей до сравнения" aria-valuemin={0} aria-valuemax={MIN_FRIENDS} aria-valuenow={Math.min(count, MIN_FRIENDS)}>
          {Array.from({ length: MIN_FRIENDS }, (_, i) => <span key={i} data-filled={i < count} />)}
        </div>
        <p>Пока ответов меньше трёх, отдельные оценки и средние баллы не показываются.</p>
      </div>}
      {!url ? <>
        <h3>Отправь приглашение</h3>
        <p>Одна личная ссылка для всех друзей. Чтобы получить больше ответов, отправь её нескольким близким людям.</p>
        <button type="button" className="button" disabled={loading} onClick={create}>{loading ? "Создаём…" : "Получить ссылку для друзей"} <span aria-hidden="true">→</span></button>
      </> : <>
        <h3>{ready ? "Пригласить ещё друзей" : "Приглашение готово"}</h3>
        <label className={styles.label} htmlFor="friends-message">Готовое сообщение для чата</label>
        <textarea id="friends-message" ref={messageField} className={styles.message} value={friendInviteMessage(url)} readOnly rows={5} onFocus={e => e.currentTarget.select()} />
        <div className={styles.actions}>
          <button type="button" className="button" onClick={() => copy("message")}>Скопировать приглашение</button>
          {canShare && <button type="button" className="button button--ghost" onClick={share}>Поделиться</button>}
        </div>
        <label className={styles.label} htmlFor="friends-link">Или только ссылка</label>
        <div className={styles.linkRow}>
          <textarea id="friends-link" ref={field} className={styles.link} readOnly rows={2} value={url} onFocus={e => e.currentTarget.select()} />
          <button type="button" className="button button--ghost" onClick={() => copy("url")}>Скопировать ссылку</button>
        </div>
        <p>Отправляй ссылку только тем, от кого хочешь получить обратную связь. Ссылка одна и та же; каждый друг отвечает самостоятельно.</p>
        <button type="button" className="button button--ghost" disabled={refreshing} onClick={() => { setStatus(""); setError(""); refreshStarted.current = true; startRefresh(() => router.refresh()); }}>{refreshing ? "Проверяем…" : "Проверить новые ответы"}</button>
      </>}
      {status && <p className={styles.status} role="status">{status}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
