"use client";

import { formatRub, PRODUCT_PRICES } from "@grani/core";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GemPortrait } from "@/components/GemPortrait";
import { reachGoal } from "@/lib/analytics";
import { GoalOnView } from "@/components/GoalOnView";
import { ScaleMeter } from "@/components/ScaleMeter";
import type { GuestBigFiveView } from "@/lib/guest-big-five-result";
import { gemAssetDir } from "@/lib/gem-assets";
import styles from "./GuestBigFiveResult.module.css";

// Гостевой бесплатный результат: тип, кристалл и шкалы сразу; сохранение, сторис, друзья и разбор — через вход
export function GuestBigFiveResult({
  view,
  onRestart,
  focusOnMount = false,
  pairIntent = false,
}: {
  view: GuestBigFiveView;
  onRestart?: () => void;
  focusOnMount?: boolean;
  pairIntent?: boolean;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  useEffect(() => {
    if (confirmRestart) confirmRef.current?.focus();
  }, [confirmRestart]);
  const gemDir = gemAssetDir(view.dir);
  useEffect(() => {
    if (focusOnMount) titleRef.current?.focus();
  }, [focusOnMount]);

  return (
    <section className={styles.result} data-testid="guest-big-five-result" aria-labelledby="guest-result-title">
      <GoalOnView goal="result_view" />
      <div className={styles.hero}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>{pairIntent ? "Совместимость · твой профиль готов" : "Твой результат"}</p>
          <h1 id="guest-result-title" className={styles.title} ref={titleRef} tabIndex={-1}>
            {view.name}
          </h1>
          <p className={styles.lead}>
            {pairIntent ? "Первый шаг готов! Сохрани свой результат через VK ID и отправь личную ссылку партнёру. Когда он пройдёт тест и подтвердит доступ, сравнение откроется бесплатно." : "Тип и пять шкал уже здесь. Чтобы сохранить результат, поделиться карточкой, позвать друзей или купить разбор — войди через VK ID."}
          </p>
          <div className={styles.heroActions}>
            {pairIntent && <Link className="button" href="/me?to=pairs" onClick={() => reachGoal("pair_invite_click")}>Позвать партнёра <span aria-hidden="true">→</span></Link>}
            <Link className={pairIntent ? "button button--ghost" : "button"} href="/login">
              Сохранить результат <span aria-hidden="true">→</span>
            </Link>
            <Link className="button button--ghost" href="/login">
              Карточка для сторис
            </Link>
            {pairIntent && <p className={styles.note}>Для сравнения платить не нужно. Карта с расширенным разбором — по желанию.</p>}
          </div>
        </header>

        <aside className={styles.card} aria-labelledby="guest-scales">
          <div className={styles.cardHead}>
            <GemPortrait dir={gemDir} size={260} priority />
            <p className={styles.cardEyebrow}>Твой тип</p>
            <p className={styles.cardName}>{view.name}</p>
          </div>
          <h2 id="guest-scales" className={styles.cardTitle}>
            Пять шкал личности
          </h2>
          <div className={styles.scales}>
            {view.scales.map((scale) => (
              <ScaleMeter key={scale.trait} scale={{ ...scale, text: "" }} />
            ))}
          </div>
        </aside>
      </div>

      <div className={styles.actions}>
        {!pairIntent && <Link className="button button--ghost" href="/me?to=pairs" onClick={() => reachGoal("pair_invite_click")}>Позвать партнёра</Link>}
        <Link className="button button--ghost" href="/login">
          Позвать друзей
        </Link>
        <Link className="button button--ghost" href="/login">
          Полный разбор — {formatRub(PRODUCT_PRICES.full)}
        </Link>
        {onRestart && (
          <button type="button" ref={restartRef} className="button button--ghost" aria-expanded={confirmRestart} aria-controls="guest-restart-confirm" onClick={() => setConfirmRestart(true)}>
            Пройти заново
          </button>
        )}
      </div>
      {onRestart && <div id="guest-restart-confirm" hidden={!confirmRestart}>
        {confirmRestart && (
          <div className={styles.restartConfirm} role="group" aria-label="Подтверждение повторного теста">
            <p>Начать тест заново? Текущий несохранённый результат будет удалён из этого браузера. Если хочешь его оставить, сначала сохрани результат.</p>
            <div className={styles.actions}>
              <button type="button" ref={confirmRef} className="button button--ghost" onClick={() => { setConfirmRestart(false); restartRef.current?.focus(); }}>Отмена</button>
              <button type="button" className="button" onClick={onRestart}>Начать заново</button>
            </div>
          </div>
        )}
      </div>}
      <p className={styles.note}>После входа результат сохранится в кабинет — можно вернуться к нему с любого устройства.</p>
    </section>
  );
}
