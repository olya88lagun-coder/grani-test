"use client";

import { formatRub, PRODUCT_PRICES } from "@grani/core";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BigFiveReportExamples } from "@/components/BigFiveReportExamples";
import { GemPortrait } from "@/components/GemPortrait";
import { reachGoal } from "@/lib/analytics";
import { GoalOnView } from "@/components/GoalOnView";
import { ScaleMeter } from "@/components/ScaleMeter";
import { guestScaleReading, profileReading, type GuestBigFiveView } from "@/lib/guest-big-five-result";
import { gemAssetDir } from "@/lib/gem-assets";
import styles from "./GuestBigFiveResult.module.css";

// Гостевой бесплатный результат: тип, кристалл и шкалы сразу; сохранение, сторис, друзья и разбор — через вход
export function GuestBigFiveResult({
  view,
  summary,
  onRestart,
  focusOnMount = false,
  pairIntent = false,
  friendsIntent = false,
}: {
  view: GuestBigFiveView;
  summary: string;
  onRestart?: () => void;
  focusOnMount?: boolean;
  pairIntent?: boolean;
  friendsIntent?: boolean;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  useEffect(() => {
    if (confirmRestart) confirmRef.current?.focus();
  }, [confirmRestart]);
  const gemDir = gemAssetDir(view.dir);
  const reading = profileReading(view.scales);
  useEffect(() => {
    if (focusOnMount) titleRef.current?.focus();
  }, [focusOnMount]);

  return (
    <section className={styles.result} data-testid="guest-big-five-result" aria-labelledby="guest-result-title">
      <GoalOnView goal="result_view" />
      <div className={styles.hero}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>{pairIntent ? "Совместимость · твой профиль готов" : friendsIntent ? "Взгляд друзей · твой профиль готов" : "Твой бесплатный результат"}</p>
          <h1 id="guest-result-title" className={styles.title} ref={titleRef} tabIndex={-1}>{view.name}</h1>
        </header>
        <div className={styles.gem}>
          <GemPortrait dir={gemDir} size={196} priority />
        </div>
        <div className={styles.heroCopy}>
          {reading.notice && <p className={styles.boundary}>{reading.notice}</p>}
          <p className={styles.lead}>{reading.lead ?? summary}</p>
          {pairIntent && <p className={styles.note}>Первый шаг готов. Пригласи партнёра: когда он пройдёт тест и подтвердит доступ, сравнение откроется бесплатно.</p>}
          {friendsIntent && <p className={styles.note}>Твой профиль готов. Сохрани его и пригласи друзей — сравнение откроется после трёх анонимных ответов.</p>}
          <div className={styles.heroActions}>
            {friendsIntent && <Link className="button" href="/me?to=friends">Позвать друзей <span aria-hidden="true">→</span></Link>}
            {pairIntent && <Link className="button" href="/me?to=pairs" onClick={() => reachGoal("pair_invite_click")}>Позвать партнёра <span aria-hidden="true">→</span></Link>}
            {!pairIntent && !friendsIntent && <a className="button" href="#guest-scales">Посмотреть пять шкал <span aria-hidden="true">↓</span></a>}
            <Link className="button button--ghost" href={friendsIntent ? "/login?to=friends" : "/login"}>
              Сохранить результат <span aria-hidden="true">→</span>
            </Link>
          </div>
          <p className={styles.note}>Сохранение через VK ID бесплатно. Все пять шкал доступны без входа.</p>
        </div>
      </div>

      <section className={styles.card} aria-labelledby="guest-scales">
        <div className={styles.sectionHead}>
          <h2 id="guest-scales">Пять шкал личности</h2>
          <p>Баллы от 0 до 100 отражают твои ответы, а не место среди других людей. Нет «хорошего» или «плохого» полюса.</p>
        </div>
        <div className={styles.scales}>
          {view.scales.map(scale => {
            const interpretation = guestScaleReading(scale);
            return (
              <article key={scale.trait} className={styles.scale} data-guest-scale={scale.trait}>
                <ScaleMeter scale={{ ...scale, text: interpretation.text }} />
                <div className={styles.poles}><span>{interpretation.low}</span><span>{interpretation.high}</span></div>
                <p>{interpretation.text}</p>
              </article>
            );
          })}
        </div>
        <Link className={styles.textLink} href="/articles/rezultaty-big-five">Как читать результаты Big Five <span aria-hidden="true">→</span></Link>
      </section>

      <section className={styles.offer} aria-labelledby="guest-report-title">
        <GoalOnView goal="big_five_guest_offer_view" targetId="guest-report-title" />
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>Полный разбор · {formatRub(PRODUCT_PRICES.full)}</p>
          <h2 id="guest-report-title">Полный разбор твоей личности</h2>
          <p>Бесплатный результат уже твой. В полном разборе — подробный портрет, советы и жизненные ситуации на основе твоих ответов.</p>
        </div>
        <ul className={styles.offerList}>
          <li><strong>Сильные стороны</strong><span>На что опираться в привычных и новых ситуациях.</span></li>
          <li><strong>Слепые зоны</strong><span>Что может мешать и как с этим работать.</span></li>
          <li><strong>В жизни</strong><span>Как общаться, работать, договариваться и справляться с конфликтами.</span></li>
          <li><strong>Персональный портрет</strong><span>Связь черт, примеры и практические рекомендации.</span></li>
        </ul>
        <BigFiveReportExamples />
        <div className={styles.heroActions}>
          <Link className="button" href="/login?to=report" onClick={() => reachGoal("report_click", { place: "guest_offer" })}>Полный разбор — {formatRub(PRODUCT_PRICES.full)} <span aria-hidden="true">→</span></Link>
          <Link className="button button--ghost" href="/pricing#price-full">Посмотреть состав и примеры</Link>
        </div>
        <p className={styles.note}>Разовая покупка, без подписки. Сначала бесплатный вход через VK ID и сохранение результата, затем оплата. При входе деньги не списываются.</p>
      </section>

      <div className={styles.actions}>
        {!pairIntent && <Link className="button button--ghost" href="/me?to=pairs" onClick={() => reachGoal("pair_invite_click")}>Позвать партнёра</Link>}
        <Link className="button button--ghost" href="/me?to=friends">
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
