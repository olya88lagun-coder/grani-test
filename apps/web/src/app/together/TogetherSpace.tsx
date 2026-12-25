"use client";

import { formatRub, TOGETHER_INVITE_NOTE_MAX, TOGETHER_PRICE_KOPECKS, TOGETHER_PRODUCT } from "@grani/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Footer } from "@/components/Footer";
import { PairFacetArt } from "@/components/PairFacetArt";
import { reachGoal, reachGoalOnce } from "@/lib/analytics";
import { markPurchase } from "@/lib/purchase-analytics";
import {
  inviteLine,
  isWaitingForPartner,
  POLL_INTERVAL_MS,
  POLL_MAX_ATTEMPTS,
  purchaseOutcome,
  spaceScreen,
  startErrorMessage,
  type PurchaseSnapshot,
  type SpaceView,
} from "@/lib/together-view";
import { callApi, LOGIN_AGAIN_URL, readSpace } from "./client";
import { ConsentCheckbox } from "./ConsentCheckbox";
import { InviteNote } from "./InviteNote";
import { PaymentForm } from "./PaymentForm";
import { ShareFriends } from "./ShareFriends";
import { TogetherCards } from "./TogetherCards";
import { useWaitingPoll } from "./useWaitingPoll";

const BUSY_RETRY_MS = 1000;
const BUSY_RETRY_LIMIT = 3;
const PRICE = formatRub(TOGETHER_PRICE_KOPECKS);

type Props = { initial: SpaceView | null; firstName: string; purchaseId: string | null; referral?: string };

const partnerName = (space: SpaceView) => space.members.find((member) => member.role !== space.myRole)?.displayName ?? "Партнёр";

export function TogetherSpace({ initial, firstName, purchaseId, referral }: Props) {
  const [space, setSpace] = useState<SpaceView | null>(initial);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [purchase, setPurchase] = useState<PurchaseSnapshot | null>(null);
  const [pollRound, setPollRound] = useState(0);
  const [pollExhausted, setPollExhausted] = useState(false);
  const [email, setEmail] = useState("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [reissuing, setReissuing] = useState(false);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const result = await readSpace();
    if (result.ok) setSpace(result.space);
    else if (result.status === 401) window.location.href = LOGIN_AGAIN_URL;
    else setError("Не получилось обновить данные. Проверьте соединение и повторите проверку.");
  }, []);

  // Возврат с оплаты: статус берётся только у сервера; опрос раз в 5 секунд, не более 12 раз, на скрытой вкладке — пауза
  useEffect(() => {
    if (!purchaseId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    setPollExhausted(false);

    const tick = async () => {
      if (cancelled) return;
      if (document.hidden) {
        timer = setTimeout(tick, POLL_INTERVAL_MS);
        return;
      }
      attempts += 1;
      const status = await callApi<PurchaseSnapshot>(`/api/together/purchases/${purchaseId}`);
      if (cancelled) return;
      if (status.status === 401) {
        window.location.href = LOGIN_AGAIN_URL;
        return;
      }
      if (status.ok) {
        if (status.body.status === "succeeded") {
          void markPurchase({ id: purchaseId, status: status.body.status, product: TOGETHER_PRODUCT, free: false });
        }
        // Сначала актуальное пространство, затем статус: успех не показывается по одному историческому granted
        if (status.body.status === "succeeded" && status.body.granted) await refresh();
        if (cancelled) return;
        setPurchase({ status: status.body.status, granted: status.body.granted });
        if (status.body.status !== "pending") return;
      }
      if (attempts >= POLL_MAX_ATTEMPTS) {
        setPollExhausted(true);
        return;
      }
      timer = setTimeout(tick, POLL_INTERVAL_MS);
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [purchaseId, pollRound, refresh]);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError(null);
    setMessage(null);
    try {
      await action();
    } finally {
      setWorking(false);
    }
  }

  const createSpace = () =>
    run(async () => {
      const result = await callApi<{ inviteUrl: string }>("/api/together/spaces", { body: { consent, from: referral } });
      if (result.status === 401) return void (window.location.href = LOGIN_AGAIN_URL);
      if (!result.ok && result.body.error !== "already_in_space") return setError(startErrorMessage(result.body.error ?? "").text);
      if (result.ok) {
        setInviteUrl(result.body.inviteUrl);
        reachGoal("together_space_created");
      }
      await refresh();
    });

  const reissue = () =>
    run(async () => {
      const result = await callApi<{ inviteUrl: string }>("/api/together/invite", { body: {} });
      if (!result.ok) return setError(startErrorMessage(result.body.error ?? "").text);
      setInviteUrl(result.body.inviteUrl);
      setCopyFeedback(null);
      setReissuing(false);
      setMessage("Новая ссылка готова. Прежняя больше не работает.");
    });

  const saveNote = () =>
    run(async () => {
      const result = await callApi<{ note: string | null }>("/api/together/invite/note", { method: "PUT", body: { note } });
      if (result.status === 401) return void (window.location.href = LOGIN_AGAIN_URL);
      if (!result.ok) {
        const failure = startErrorMessage(result.body.error ?? "");
        setError(failure.text);
        if (failure.reload) await refresh();
        return;
      }
      setNote(result.body.note ?? "");
      setMessage(result.body.note ? "Записка сохранена. Партнёр увидит её на странице приглашения." : "Записка убрана.");
    });

  const respond = (accept: boolean) =>
    run(async () => {
      const result = await callApi("/api/together/invite/confirm", { body: { accept } });
      if (!result.ok) setError(startErrorMessage(result.body.error ?? "").text);
      else if (accept) reachGoal("together_partner_confirmed");
      await refresh();
    });

  const copyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopyFeedback("Ссылка скопирована. Отправьте её партнёру лично.");
    } catch {
      linkRef.current?.select();
      setCopyFeedback("Ссылка выделена. Скопируйте её вручную.");
    }
  };

  const startPayment = () =>
    run(async () => {
      if (paymentBlocked) return;
      setPaymentError(null);
      setPaymentMessage(null);
      for (let attempt = 0; attempt <= BUSY_RETRY_LIMIT; attempt += 1) {
        const result = await callApi<{ url: string }>("/api/together/purchases", { body: { email } });
        if (result.ok) {
          if (!space?.access.accessUntil) reachGoal("together_checkout_start");
          window.location.href = result.body.url;
          return;
        }
        const failure = startErrorMessage(result.status === 401 ? "unauthorized" : (result.body.error ?? ""));
        if (failure.login) return void (window.location.href = LOGIN_AGAIN_URL);
        if (failure.retry && attempt < BUSY_RETRY_LIMIT) {
          setPaymentMessage(failure.text);
          await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
          continue;
        }
        setPaymentMessage(null);
        setPaymentError(failure.text);
        if (failure.reload) await refresh();
        return;
      }
    });

  const leave = () =>
    run(async () => {
      const result = await callApi("/api/together/leave", { body: { acknowledged: true } });
      if (!result.ok && result.status !== 404) return setError(startErrorMessage(result.body.error ?? "").text);
      setLeaving(false);
      setAcknowledged(false);
      setInviteUrl(null);
      setCopyFeedback(null);
      await refresh();
    });

  const refreshSpace = useCallback(() => void refresh(), [refresh]);

  const screen = spaceScreen(space);
  const waiting = isWaitingForPartner(screen);
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (waiting) {
      wasWaiting.current = true;
      reachGoalOnce("fx_wait_seen");
    }
  }, [waiting]);
  const joinedNow = space?.status === "active" && wasWaiting.current;
  useEffect(() => {
    if (joinedNow) reachGoalOnce("fx_wait_confirmed");
  }, [joinedNow]);
  useWaitingPoll(isWaitingForPartner(screen), setSpace);
  const outcome = purchase ? purchaseOutcome(purchase, space) : null;
  const paymentBlocked = Boolean(purchaseId && outcome !== "success" && outcome !== "cancelled");
  const checkingPayment = (
    <p className="tc-payment-feedback" role="status">Повторная оплата пока недоступна. <a href="#together-payment-result">Проверить предыдущий платёж</a>.</p>
  );

  const spaceActions = space && <section className="stack">
    <p className="muted"><a href="/together/about">Как «Вдвоём» выглядит для тех, кто видит его впервые</a></p>
    {!leaving && <button type="button" className="button button--ghost" onClick={() => setLeaving(true)}>Выйти из пространства</button>}
    {leaving && <div className="card stack" role="dialog" aria-labelledby="leave-title">
      <h2 id="leave-title" className="display">Выйти из пространства?</h2>
      <p>Совместная программа и доступ прекратятся для обоих участников. Остаток оплаченного срока автоматически не переносится, но плательщик может запросить возврат за неиспользованные сутки: условия в <a href="/offer" target="_blank" rel="noopener">оферте</a>.</p>
      <label className="choice"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /><span>Я понимаю последствия</span></label>
      <button type="button" className="button button--block" disabled={!acknowledged || working} onClick={leave}>Выйти из пространства</button>
      <button type="button" className="button button--ghost button--block" onClick={() => setLeaving(false)}>Остаться</button>
    </div>}
  </section>;

  return (
    <div className="stack" data-together-active={space?.status === "active" ? "" : undefined}>
      {purchaseId && <PurchaseResult outcome={outcome} exhausted={pollExhausted} onCheck={() => setPollRound((round) => round + 1)} />}

      {screen === "start" && (
        <section className="card stack together-flow-card">
          <p className="eyebrow">Шаг 1 из 3 · создание</p>
          <h1 className="display">{firstName}, начнём с двоих</h1>
          <p className="lead">Создайте пространство бесплатно. Вы получите личную ссылку, партнёр отправит запрос, а вы подтвердите его. После этого откроются три вводные карточки на двоих.</p>
          <ConsentCheckbox id="together-consent" checked={consent} onChange={setConsent} />
          <button type="button" className="button button--block" disabled={working || !consent} onClick={createSpace}>
            {working ? "Создаём пространство…" : "Создать и получить приглашение"}
          </button>
        </section>
      )}

      {(waiting || (space?.status === "active" && wasWaiting.current)) && (
        <PairFacetArt joined={!waiting} waiting={waiting} animateJoin={!waiting} />
      )}

      {screen === "invite" && space && (
        <section className="card stack together-flow-card">
          <p className="eyebrow">Шаг 2 из 3 · приглашение</p>
          <h1 className="display">{inviteUrl ? "Ваше приглашение готово" : "Ждём запрос партнёра"}</h1>
          {inviteUrl ? (
            <>
              <p className="lead">Отправьте ссылку лично. Когда партнёр войдёт и отправит запрос, вы подтвердите его имя.</p>
              <div className="stack buy-form">
                <label className="buy-form__label" htmlFor="together-link">Личная ссылка</label>
                <input id="together-link" ref={linkRef} className="buy-form__input" readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} />
              </div>
              <button type="button" className="button button--block" onClick={copyLink}>Скопировать ссылку</button>
              {copyFeedback && <p className="together-action-feedback" role="status">{copyFeedback}</p>}
              <p className="muted">Приглашение действует 7 суток. Сохраните ссылку сейчас: при следующем входе мы не сможем её показать.</p>
            </>
          ) : (
            <p className="lead">Если вы уже отправили ссылку, просто дождитесь запроса: статус обновляется автоматически. Если ссылка потерялась или истекла, выпустите новую — прежняя перестанет работать.</p>
          )}
          {inviteLine(space.invite) && (
            <p className="muted" role="status">
              {inviteLine(space.invite)}
            </p>
          )}
          {reissuing ? (
            <div className="stack">
              <p>Прежняя ссылка перестанет работать. Новую нужно отправить партнёру.</p>
              <button type="button" className="button button--block" disabled={working} onClick={reissue}>Да, выпустить новую</button>
              <button type="button" className="button button--ghost button--block" onClick={() => setReissuing(false)}>Отмена</button>
            </div>
          ) : (
            <button type="button" className="button button--ghost button--block" onClick={() => setReissuing(true)}>
              {inviteUrl ? "Выпустить новую ссылку" : "Создать новую ссылку"}
            </button>
          )}
          <InviteNote note={note} maxLength={TOGETHER_INVITE_NOTE_MAX} working={working} onChange={setNote} onSave={() => void saveNote()} />
          <button type="button" className="button button--ghost button--block" disabled={working} onClick={() => run(refresh)}>Обновить статус</button>
        </section>
      )}

      {screen === "confirm" && space?.pendingRequest && (
        <section className="card stack together-flow-card">
          <p className="eyebrow">Шаг 3 из 3 · подтверждение</p>
          <h1 className="display">Это ваш человек?</h1>
          <p className="lead">Проверьте имя аккаунта, который отправил запрос. Подтверждайте только того, кого пригласили.</p>
          <p className="eyebrow">Отображаемое имя аккаунта</p>
          <p className="together-partner-name">{space.pendingRequest.displayName}</p>
          <button type="button" className="button button--block" disabled={working} onClick={() => respond(true)}>Да, подтвердить партнёра</button>
          <button type="button" className="button button--ghost button--block" disabled={working} onClick={() => respond(false)}>Отклонить запрос</button>
          <p className="muted">После подтверждения вам обоим откроются три бесплатные карточки. Отказ не закрывает пространство: приглашение снова можно использовать.</p>
        </section>
      )}

      {space?.status === "active" && (
        <TogetherCards
          space={space}
          firstName={firstName}
          partnerName={partnerName(space)}
          price={PRICE}
          accessActive={space.access.active}
          onGone={refreshSpace}
          onAccessCheck={refreshSpace}
          renderPayment={() => paymentBlocked ? checkingPayment : (
            <PaymentForm idPrefix="together" email={email} onEmail={setEmail} onSubmit={() => void startPayment()} working={working} label={`Перейти к оплате ${PRICE}`} workingLabel="Готовим оплату…" error={paymentError} status={paymentMessage} legal />
          )}
          renew={paymentBlocked ? checkingPayment : space.access.canRenew ? (
            <div className="stack">
              <PaymentForm idPrefix="together-renew" email={email} onEmail={setEmail} onSubmit={() => void startPayment()} working={working} label={space.access.active ? "Добавить ещё 30 дней" : `Продлить на 30 дней за ${PRICE}`} ghost workingLabel="Готовим оплату…" error={paymentError} status={paymentMessage} legal />
              <p className="muted">Продление добавляет период после текущего. История сохраняется.</p>
            </div>
          ) : <p className="muted">Следующий период уже оплачен. Новую оплату предложим, когда останется не больше 30 суток доступа.</p>}
          extras={<><ShareFriends />{spaceActions}<Footer /></>}
        />
      )}
      {space?.status !== "active" && spaceActions}

      {message && <p role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function PurchaseResult({ outcome, exhausted, onCheck }: { outcome: ReturnType<typeof purchaseOutcome> | null; exhausted: boolean; onCheck: () => void }) {
  if (outcome === "success") {
    return (
      <section id="together-payment-result" className="card stack" role="status">
        <h2 className="display">Доступ открыт для двоих</h2>
        <p>Платёж подтверждён. Теперь вы оба можете продолжить с текущей карточки — история и прогресс на месте.</p>
      </section>
    );
  }
  if (outcome === "cancelled") {
    return (
      <section id="together-payment-result" className="card stack" role="status">
        <h2 className="display">Оплата не завершена</h2>
        <p>Доступ по этому платежу не открыт. Можно повторить оплату ниже или вернуться к карточкам позже.</p>
      </section>
    );
  }
  if (outcome === "delayed" || outcome === "closed") {
    return (
      <section id="together-payment-result" className="card stack" role="status">
        <h2 className="display">Платёж подтверждён. Доступ проверяем.</h2>
        <p>Не оплачивайте повторно. Если пространство закрыто или доступ не выдан, потребуется проверка.</p>
        <button type="button" className="button button--ghost" onClick={onCheck}>Проверить ещё раз</button>
        <a href="/contacts">Связаться с поддержкой</a>
      </section>
    );
  }
  return (
    <section id="together-payment-result" className="card stack" role="status">
      <h2 className="display">Проверяем оплату</h2>
      <p>Ждём подтверждение платежа и выдачу доступа обоим. Не оплачивайте повторно.</p>
      {exhausted && <>
        <p className="muted">Не получили подтверждение за время проверки. Если оплата прошла, не создавайте новый платёж.</p>
        <button type="button" className="button button--ghost" onClick={onCheck}>Проверить статус</button>
        <a href="/contacts">Связаться с поддержкой</a>
      </>}
    </section>
  );
}
