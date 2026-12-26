"use client";

import type { ShortTestDefinition } from "@grani/content/short-tests";
import { formatRub, PRODUCT_PRICES } from "@grani/core";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GoalOnView } from "@/components/GoalOnView";
import { reachGoal } from "@/lib/analytics";
import { quadrantLabels, temperamentCandidates, type ShortResultView } from "@/lib/short-test-result";
import { AxisMap } from "./AxisMap";
import { AttachmentPairArt } from "./AttachmentPairArt";
import { ShortResultShare } from "./ShortResultShare";
import pairStyles from "./attachment-pair.module.css";
import styles from "./short-tests.module.css";

// saved — сохранённый результат на /short/[id]: без «Пройти заново» и без кнопки разбора (покупка там своя)
export function ShortTestResult({
  test,
  view,
  onRestart,
  onOpenReport,
  focusOnMount = false,
  saved = false,
  partnerInvite = false,
}: {
  test: ShortTestDefinition;
  view: ShortResultView;
  onRestart?: () => void;
  // intent: личный разбор или позвать партнёра; ответы уходят на сервер только по этим кнопкам
  onOpenReport?: (intent: "report" | "pair") => Promise<string | null>;
  focusOnMount?: boolean;
  saved?: boolean;
  // Результат партнёра, пришедшего по приглашению: вместо покупки и приглашения — переход к общей карте
  partnerInvite?: boolean;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const cancelRestartRef = useRef<HTMLButtonElement>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);

  useEffect(() => {
    if (confirmRestart) cancelRestartRef.current?.focus();
  }, [confirmRestart]);
  const [opening, setOpening] = useState<"pair" | "report" | null>(null);
  const openingRef = useRef(false);
  const [openError, setOpenError] = useState<string | null>(null);
  async function openReport(intent: "report" | "pair") {
    if (!onOpenReport || openingRef.current) return;
    openingRef.current = true;
    if (test.slug === "attachment" && !saved && !partnerInvite) {
      reachGoal(intent === "report" ? "attachment_report_click" : "attachment_pair_click");
    }
    setOpening(intent);
    setOpenError(null);
    const error = await onOpenReport(intent);
    if (error) {
      setOpenError(error);
      setOpening(null);
      openingRef.current = false;
    }
  }
  // Кнопка отправки исчезла вместе с тестом: фокус переводим на результат, чтобы клавиатура и читалка не потерялись.
  // При открытии сохранённого результата фокус не трогаем — человек только зашёл на страницу
  useEffect(() => {
    if (focusOnMount) titleRef.current?.focus();
  }, [focusOnMount]);
  // Ось X — вторая ось теста, ось Y — первая: у привязанности это избегание и тревожность
  const [yAxis, xAxis] = view.axes as [ShortResultView["axes"][number], ShortResultView["axes"][number]];
  const faceted = test.slug === "temperament";
  const attachment = test.slug === "attachment";
  const resultVariant = faceted ? styles.facetedResult : attachment ? styles.attachmentResult : "";
  const mapTexture = faceted ? "/temperament/result-map.webp" : attachment ? "/attachment/pair-map.webp" : undefined;
  const mixed = attachment && view.axes.some((axis) => axis.mixed);
  const candidates = faceted ? temperamentCandidates(test, view) : [];
  const temperamentMixed = faceted && view.axes.some((axis) => axis.mixed);
  const confirmableRestart = attachment || faceted;
  const resultTitle = temperamentMixed ? "Смешанный темперамент" : view.type.name;
  const reflection = view.type.key === "secure"
    ? "В каких ситуациях мне легко говорить о своих потребностях, а в каких я предпочитаю промолчать?"
    : view.type.key === "anxious"
      ? "Когда близкий человек не отвечает, что я знаю точно, а что только предполагаю?"
      : view.type.key === "avoidant"
        ? "Как мне удобнее говорить о необходимости личного пространства, не прерывая общение?"
        : "В какие моменты мне хочется сблизиться, а в какие — отдалиться? Что меняется в ситуации?";
  const share = (
    <ShortResultShare
      path={temperamentMixed ? test.path : `${test.path}/${view.type.slug}`}
      generalTest={temperamentMixed}
      typeName={view.type.name}
      shareTitle={
        attachment
          ? `Мой тип привязанности — ${view.type.name}`
          : faceted
            ? temperamentMixed ? "Тест на темперамент — Грани" : `Мой темперамент — ${view.type.name}`
            : `Мой тип — ${view.type.name}`
      }
    />
  );
  return (
    <section className={`${styles.result} ${resultVariant}`} data-band="night" aria-labelledby="short-result-title" data-testid="short-result">
      {faceted && !saved && <GoalOnView goal="temperament_result_view" targetId="short-result-title" />}
      {attachment && !saved && !partnerInvite && <GoalOnView goal="attachment_result_view" targetId="short-result-title" />}
      <header className={styles.resultHeader}>
        {(attachment || faceted) && <p className={styles.resultKicker}>Ваш результат теста</p>}
        <h2 id="short-result-title" className={styles.resultTitle} ref={titleRef} tabIndex={-1}>{resultTitle}</h2>
        <p className={styles.tagline}>{temperamentMixed ? (candidates.length === 4 ? "Обе шкалы близки к середине." : "Одна из шкал близка к середине.") : mixed ? "Результат близок к границе типов." : view.type.tagline}</p>
        {faceted && <p className={styles.summary}>{temperamentMixed ? "Ваши ответы не выделяют один тип однозначно. Смотрите на обе шкалы и сопоставляйте их со своим опытом, а не с жёстким ярлыком." : view.type.summary}</p>}
        {mixed && <p className={styles.mixedNote} data-testid="attachment-mixed-note">{view.axes.filter((axis) => axis.mixed).length === 2 ? "Обе шкалы близки" : "Одна из шкал близка"} к середине. Название условно: реакции могут различаться в зависимости от ситуации и отношений.</p>}
      </header>
      <div className={styles.resultGrid}>
        <AxisMap
          xLabel={xAxis.info.label}
          yLabel={yAxis.info.label}
          x={xAxis.value}
          y={yAxis.value}
          quadrantLabels={quadrantLabels(test, xAxis.info.key, yAxis.info.key)}
          texture={mapTexture}
        />
        <div className={styles.axes}>
          {(attachment || faceted) && <p className={styles.axisIntro}>Две независимые шкалы</p>}
          {view.axes.map((axis) => (
            <div key={axis.info.key} className={styles.axis}>
              <div className={styles.axisHead}>
                <span>{axis.info.label}{(attachment || faceted) && <small className={styles.axisLevel}>{axis.mixed ? "Около середины" : axis.value >= test.scoring.threshold ? "Выше середины" : "Ниже середины"}</small>}</span>
                <b>{axis.value}%</b>
              </div>
              <div className={styles.meter} aria-hidden="true">
                <span style={{ width: `${axis.value}%` }} />
              </div>
              {(attachment || faceted) && <div className={styles.scaleLabels} aria-hidden="true"><span>0</span><span>{test.scoring.threshold}</span><span>100</span></div>}
              <p>{axis.text}</p>
            </div>
          ))}
          {attachment && <p className={styles.scaleHelp}>Проценты — баллы на шкалах от 0 до 100, не вероятность и не оценка качества отношений.</p>}
          {faceted && <p className={styles.scaleHelp}>Баллы от 0 до 100 показывают положение на каждой шкале, а не долю темперамента. Значения 45–55 — пограничная зона.</p>}
        </div>
      </div>
      <div className={styles.explanation}>
        {attachment && <h3 className={styles.resultSectionTitle}>Что это значит для вас</h3>}
        {!faceted && <p className={styles.summary}>{mixed ? "Сопоставьте объяснения шкал выше со своим опытом. Название типа — ориентир, а не точный ярлык: важны ситуации, в которых вы замечаете тревогу или потребность в дистанции." : view.type.summary}</p>}
        <p className={styles.disclaimer}>{test.disclaimer}</p>
      </div>
      {attachment && (
        <section className={styles.attachmentReflection} aria-labelledby="attachment-reflection-title">
          <h3 id="attachment-reflection-title">Вопрос для себя</h3>
          <p>{mixed ? "Вспомните, когда вам было комфортно рядом с близким человеком, а когда хотелось отдалиться или получить подтверждение. Чем отличались эти ситуации?" : reflection}</p>
          <Link className={styles.attachmentReadingLink} href={`${test.path}/${view.type.slug}`}>Подробнее о своём типе</Link>
        </section>
      )}
      {faceted && (
        <section className={styles.temperamentReading} aria-labelledby="temperament-reading-title">
          <h3 id="temperament-reading-title">{temperamentMixed ? "Какие типы стоит сравнить" : "Как использовать результат"}</h3>
          <p>{temperamentMixed ? "При пограничных баллах рассмотрите эти описания как ориентиры, а не обязательные характеристики." : "Сравните описание с тем, как вы ведёте себя на работе, в общении и в стрессовых ситуациях."}</p>
          <div className={styles.temperamentCandidateGrid}>
            {candidates.map((type) => (
              <Link key={type.key} href={`${test.path}/${type.slug}`} onClick={() => reachGoal("temperament_type_click")}>
                <strong>{type.name}</strong><span>{type.tagline}</span><span className={styles.candidateAction}>Читать описание →</span>
              </Link>
            ))}
          </div>
          <p><strong>Вопрос для себя:</strong> После каких ситуаций вам хочется восстановиться в тишине, а когда помогают общение и движение? Как меняются ваши реакции под нагрузкой?</p>
        </section>
      )}
      {faceted && (
        <section className={styles.temperamentNext} aria-labelledby="temperament-next-title">
          <h3 id="temperament-next-title">Узнайте себя глубже</h3>
          <p>Темперамент описывает две стороны поведения. Другие тесты помогут увидеть более полную картину.</p>
          <div className={styles.temperamentNextGrid}>
            <div><h4>Большая пятёрка (Big Five)</h4><p>Пять черт личности: общение, эмоции, открытость, организованность и доброжелательность.</p><Link className="button" href="/big-five-test" onClick={() => reachGoal("temperament_big_five_click")}>Пройти бесплатный Big Five →</Link></div>
            <div><h4>Тип привязанности</h4><p>Как вы строите близость, реагируете на дистанцию и чувствуете себя в отношениях.</p><Link className="button button--ghost" href="/privyazannost" onClick={() => reachGoal("temperament_attachment_click")}>Пройти тест на привязанность →</Link></div>
          </div>
        </section>
      )}
      {!attachment && share}
      {!saved && partnerInvite && onOpenReport && (
        <div className={pairStyles.partnerAction}>
          <button type="button" className="button" onClick={() => openReport("pair")} disabled={opening !== null}>
            {opening ? "Открываем…" : "Увидеть общую карту"}
          </button>
          <p className={styles.disclaimer}>Нужно войти через VK и согласиться объединить результаты.</p>
        </div>
      )}
      {!saved && !partnerInvite && onOpenReport && (test.reportOffer || test.pairOffer) && (
        <div className={pairStyles.resultOffers}>
          {test.pairOffer && (
            <section className={`${pairStyles.resultOffer} ${pairStyles.resultPairOffer}`}>
              <p className={pairStyles.offerKind}>Бесплатная карта пары</p>
              <AttachmentPairArt />
              <h3>{test.pairOffer.title}</h3>
              <p>{test.pairOffer.lead}</p>
              <p className={pairStyles.offerHint}>Если вы ещё не вошли, потребуется вход через VK ID.</p>
              <button type="button" className="button button--ghost" onClick={() => openReport("pair")} disabled={opening !== null}>
                {opening === "pair" ? "Открываем…" : "Пройти вдвоём с партнёром"}
              </button>
            </section>
          )}
          {test.reportOffer && (
            <section className={`${pairStyles.resultOffer} ${pairStyles.resultSoloOffer}`}>
              <p className={pairStyles.offerKind}>Личный разбор · разовая покупка</p>
              <h3>{test.reportOffer.title}</h3>
              <ul className={pairStyles.soloPreview} role="list">
                {test.reportOffer.preview.filter((_, index) => index < 3 || index === test.reportOffer!.preview.length - 1).map((item) => <li key={item}>{item}</li>)}
              </ul>
              <p className={pairStyles.offerHint}>Если нужно, войдите через VK ID. Оплата — отдельно. Разбор доступен при повторном прохождении.</p>
              <button type="button" className="button" onClick={() => openReport("report")} disabled={opening !== null}>
                {opening === "report" ? "Открываем…" : `Открыть личный разбор — ${formatRub(PRODUCT_PRICES.attachment_solo)}`}
              </button>
            </section>
          )}
        </div>
      )}
      {openError && (
        <p className="error" role="alert">
          {openError}
        </p>
      )}
      {attachment && share}
      <div className={styles.actions}>
        {!attachment && !faceted && <Link className={saved || test.pairOffer ? "button button--ghost" : "button"} href={`${test.path}/${view.type.slug}`}>
          Подробнее о своём типе
        </Link>}
        {!faceted && <Link className="button button--ghost" href="/big-five-test">
          {attachment ? "Узнать свои черты личности — Big Five" : "Почему у вас так — тест Big Five"}
        </Link>}
        {onRestart && !saved && (
          <button ref={restartRef} type="button" className="button button--ghost" onClick={confirmableRestart ? () => setConfirmRestart(true) : onRestart} aria-expanded={confirmableRestart ? confirmRestart : undefined}>
            Пройти заново
          </button>
        )}
      </div>
      {confirmableRestart && onRestart && !saved && confirmRestart && (
        <div className={styles.restartConfirmation} role="group" aria-label="Подтверждение повторного прохождения">
          <p><strong>Начать тест заново?</strong></p>
          <p>Текущий результат в этом браузере будет заменён.{attachment && " Сохранённые в профиле разборы останутся доступны."}</p>
          <div className={styles.actions}>
            <button ref={cancelRestartRef} type="button" className="button button--ghost" onClick={() => { setConfirmRestart(false); restartRef.current?.focus(); }}>Отмена</button>
            <button type="button" className="button" onClick={onRestart}>Начать заново</button>
          </div>
        </div>
      )}
    </section>
  );
}
