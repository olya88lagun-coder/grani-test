"use client";

import { formatRub, PRODUCT_PRICES } from "@grani/core";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GemPortrait } from "@/components/GemPortrait";
import { reachGoal } from "@/lib/analytics";
import { GoalOnView } from "@/components/GoalOnView";
import { ScaleMeter } from "@/components/ScaleMeter";
import { guestScaleReading, type GuestBigFiveView } from "@/lib/guest-big-five-result";
import { gemAssetDir } from "@/lib/gem-assets";
import styles from "./GuestBigFiveResult.module.css";

// Гостевой бесплатный результат: тип, кристалл и шкалы сразу; сохранение, сторис, друзья и разбор — через вход
export function GuestBigFiveResult({
  view,
  summary,
  onRestart,
  focusOnMount = false,
  pairIntent = false,
}: {
  view: GuestBigFiveView;
  summary: string;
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
          <p className={styles.eyebrow}>{pairIntent ? "Совместимость · твой профиль готов" : "Твой бесплатный результат"}</p>
          <h1 id="guest-result-title" className={styles.title} ref={titleRef} tabIndex={-1}>{view.name}</h1>
        </header>
        <div className={styles.gem}>
          <GemPortrait dir={gemDir} size={196} priority />
        </div>
        <div className={styles.heroCopy}>
          {view.scales.some(scale => scale.trait !== "stability" && scale.borderline) && (
            <p className={styles.boundary}>Часть шкал близка к середине. Тип — ориентир, а не ярлык: у тебя могут сочетаться черты соседних типов.</p>
          )}
          <p className={styles.lead}>{summary}</p>
          {pairIntent && <p className={styles.note}>Первый шаг готов. Пригласи партнёра: когда он пройдёт тест и подтвердит доступ, сравнение откроется бесплатно.</p>}
          <div className={styles.heroActions}>
            {pairIntent && <Link className="button" href="/me?to=pairs" onClick={() => reachGoal("pair_invite_click")}>Позвать партнёра <span aria-hidden="true">→</span></Link>}
            <Link className={pairIntent ? "button button--ghost" : "button"} href="/login">
              Сохранить результат <span aria-hidden="true">→</span>
            </Link>
          </div>
          <p className={styles.note}>Через VK ID бесплатно. Без входа можешь прочитать тип и все пять шкал ниже.</p>
        </div>
      </div>

      <section className={styles.card} aria-labelledby="guest-scales">
        <div className={styles.sectionHead}>
          <h2 id="guest-scales">Пять шкал личности</h2>
          <p>Баллы от 0 до 100 отражают твои ответы, а не место среди других людей. Нет «хорошего» или «плохого» полюса.</p>
        </div>
        <div className={styles.scales}>
          {view.scales.map(scale => {
            const reading = guestScaleReading(scale);
            return (
              <article key={scale.trait} className={styles.scale} data-guest-scale={scale.trait}>
                <ScaleMeter scale={{ ...scale, text: reading.text }} />
                <div className={styles.poles}><span>{reading.low}</span><span>{reading.high}</span></div>
                <p>{reading.text}</p>
              </article>
            );
          })}
        </div>
        <Link className={styles.textLink} href="/articles/rezultaty-big-five">Как читать результаты Big Five <span aria-hidden="true">→</span></Link>
      </section>

      <section className={styles.offer} aria-labelledby="guest-report-title">
        <GoalOnView goal="big_five_guest_offer_view" targetId="guest-report-title" />
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>Полный разбор</p>
          <h2 id="guest-report-title">От пяти шкал — к личному портрету</h2>
          <p>Если хочешь узнать, как сочетание твоих черт проявляется в жизни, в полном разборе есть:</p>
        </div>
        <ul className={styles.offerList}>
          <li><strong>Сильные стороны</strong><span>На что опираться в привычных и новых ситуациях.</span></li>
          <li><strong>Слепые зоны</strong><span>Что может мешать и как с этим работать.</span></li>
          <li><strong>Отношения и работа</strong><span>Как общаться, договариваться и справляться с конфликтами.</span></li>
          <li><strong>Персональный портрет</strong><span>Связь черт, примеры и практические рекомендации.</span></li>
        </ul>
        <div className={styles.heroActions}>
          <Link className="button" href="/login?to=report" onClick={() => reachGoal("report_click", { place: "guest_offer" })}>Полный разбор — {formatRub(PRODUCT_PRICES.full)} <span aria-hidden="true">→</span></Link>
          <Link className="button button--ghost" href="/pricing#price-full">Посмотреть состав и примеры</Link>
        </div>
        <p className={styles.note}>После бесплатного входа через VK ID ты вернёшься к предложению разбора. Оплата не списывается при входе.</p>
      </section>

      <div className={styles.actions}>
        {!pairIntent && <Link className="button button--ghost" href="/me?to=pairs" onClick={() => reachGoal("pair_invite_click")}>Позвать партнёра</Link>}
        <Link className="button button--ghost" href="/login">
          Позвать друзей
        </Link>
        <Link className="button button--ghost" href="/login">Карточка для сторис</Link>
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
      <p className={styles.note}>Материалы для самопознания, не психологическая и не медицинская диагностика.</p>
    </section>
  );
}
