"use client";

import type { ReactNode } from "react";
import { lockTitle, partnerStatusText, type AnswerValues, type CardFieldView, type CardLockView, type CardView } from "@/lib/together-cards-view";
import { GoalOnView } from "@/components/GoalOnView";
import { SeasonRoadmap } from "./SeasonRoadmap";
import { ReplyOpening } from "./ReplyOpening";

export function CardHeader({ card }: { card: CardView }) {
  const compact = card.state === "answer" && !card.locked;
  const paymentPreview = card.locked && card.lock?.kind !== "month";
  return (
    <header className={paymentPreview ? "stack tc-paywall-preview" : "stack"}>
      <p className="eyebrow">
        {paymentPreview ? "Следующая карточка" : `Карточка ${card.position}`} · {card.estimatedMinutes} мин
        {card.kind === "intro" && <span className="tc-intro-step">Вводная {card.position} из 3</span>}
      </p>
      <h2 className={compact ? "eyebrow tc-card-title" : paymentPreview ? "display tc-sub" : "display tc-title"} tabIndex={-1} data-card-heading>{card.title}</h2>
      <p className={compact ? "lead tc-question" : "lead"}>{card.prompt}</p>
    </header>
  );
}

// Тексты ответа по подписям из снимка карточки; пустые поля не показываем
export function AnswerTexts({ fields: schema, values }: { fields: readonly CardFieldView[]; values: AnswerValues }) {
  const fields = schema.filter((field) => field.type === "short_text" && typeof values[field.id] === "string" && String(values[field.id]).trim() !== "");
  return (
    <div className="stack">
      {fields.map((field) => (
        <div key={field.id}>
          {field.id !== "answer" && <p className="eyebrow">{field.label}</p>}
          <p className="tc-text">{String(values[field.id])}</p>
        </div>
      ))}
    </div>
  );
}

type FormProps = {
  card: CardView;
  values: AnswerValues;
  onChange: (values: AnswerValues) => void;
  onSubmit: () => void;
  working: boolean;
  fieldError: string | null;
  submitLabel: string;
  onCancel?: () => void;
};

export function AnswerForm({ card, values, onChange, onSubmit, working, fieldError, submitLabel, onCancel }: FormProps) {
  const texts = card.fields.filter((field) => field.type === "short_text");
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {card.hint && <p className="muted tc-flow">{card.hint}</p>}
      {texts.map((field) => {
        const value = typeof values[field.id] === "string" ? String(values[field.id]) : "";
        const long = field.id === "answer" || (field.maxLength ?? 0) > 200;
        const id = `tc-field-${field.id}`;
        const count = [...value].length;
        const overLimit = field.maxLength !== undefined && count > field.maxLength;
        const countId = field.maxLength ? `${id}-count` : undefined;
        return (
          <div key={field.id} className="stack buy-form">
            <label className={`buy-form__label${field.label.trim() === card.prompt.trim() ? " tc-label-hidden" : ""}`} htmlFor={id}>
              {field.label}
              {!field.required && " (необязательно)"}
            </label>
            {long ? (
              <textarea id={id} className="buy-form__input tc-textarea" rows={3} required={field.required} aria-invalid={fieldError || overLimit ? true : undefined} aria-describedby={countId} value={value} onChange={(event) => onChange({ ...values, [field.id]: event.target.value })} />
            ) : (
              <input id={id} className="buy-form__input" required={field.required} aria-invalid={fieldError || overLimit ? true : undefined} aria-describedby={countId} value={value} onChange={(event) => onChange({ ...values, [field.id]: event.target.value })} />
            )}
            {field.maxLength && <p id={countId} className={`buy-form__hint${overLimit ? " tc-count-over" : ""}`}>{count} из {field.maxLength}{overLimit ? " · сократите ответ" : ""}</p>}
          </div>
        );
      })}
      {fieldError && <p className="error" role="alert">{fieldError}</p>}
      <button type="submit" className="button button--block" disabled={working}>{working ? "Отправляем…" : submitLabel}</button>
      {onCancel && <button type="button" className="button button--ghost button--block" disabled={working} onClick={onCancel}>Отмена</button>}
    </form>
  );
}

export function PartnerStatus({ card, partnerName }: { card: CardView; partnerName: string }) {
  return (
    <div className="tc-partner-status" data-partner-status={card.partner.status} role="status">
      <span className="tc-status-dot" aria-hidden="true" />
      <span>{partnerStatusText(card.partner.status, partnerName)}</span>
    </div>
  );
}

type WaitingProps = { card: CardView; partnerName: string; working: boolean; checking: boolean; checkMessage: string | null; pollExhausted: boolean; onEdit: () => void; onDelete: () => void; onCheck: () => void; onSkip: () => void };

export function WaitingPanel({ card, partnerName, working, checking, checkMessage, pollExhausted, onEdit, onDelete, onCheck, onSkip }: WaitingProps) {
  return (
    <div className="stack">
      <section className="tc-paper stack" aria-live="polite">
        <p className="tc-wait-status"><span className="tc-status-dot" aria-hidden="true" /> Ваш ответ сохранён · ждём партнёра</p>
        <h3 className="display tc-sub">Ваш ответ на месте</h3>
        <p>Когда {partnerName} ответит, здесь откроются оба ответа. Можно спокойно закрыть страницу и вернуться позже.</p>
        {card.mine && <AnswerTexts fields={card.fields} values={card.mine.fields} />}
      </section>
      <div className="tc-wait-actions">
        <button type="button" className="button button--block" disabled={working || checking} onClick={onCheck}>{checking ? "Проверяем…" : "Проверить ответы"}</button>
        <p className="tc-check-message" role="status">{checking ? "Уточняем статус ответа…" : checkMessage ?? (pollExhausted ? "Автопроверка на паузе. Проверьте ответы вручную или вернитесь позже." : "Пока вкладка открыта, статус проверяется автоматически.")}</p>
        <div className="tc-actions tc-wait-secondary">
          <button type="button" className="button button--ghost" disabled={working || checking} onClick={onEdit}>Изменить ответ</button>
          <button type="button" className="button button--ghost" disabled={working || checking} onClick={onDelete}>Удалить ответ</button>
          <button type="button" className="button button--ghost" disabled={working || checking} onClick={onSkip}>Пропустить карточку</button>
        </div>
      </div>
    </div>
  );
}

type RevealProps = {
  card: CardView;
  animate: boolean;
  partnerName: string;
  working: boolean;
  doneIntent: boolean;
  onDoneIntent: (value: boolean) => void;
  onToggle: (fieldId: string, value: boolean) => void;
  onEdit: () => void;
  onContinue: () => void;
};

export function RevealPanel({ card, animate, partnerName, working, doneIntent, onDoneIntent, onToggle, onEdit, onContinue }: RevealProps) {
  const mine = card.mine;
  const partner = card.partner;
  const booleans = card.fields.filter((field) => field.type === "boolean" && field.availableAt === "after_reveal");
  const alreadyDone = mine?.done === true;
  return (
    <div className="stack">
      <ReplyOpening animate={animate}>
        <section className="tc-paper stack">
          <p className="eyebrow">Ваш ответ{mine && mine.revision > 1 ? " · изменён" : ""}</p>
          {mine && <AnswerTexts fields={card.fields} values={mine.fields} />}
          {mine && booleans.length > 0 && (
            <div className="stack">
              {booleans.map((field) => (
                <label key={field.id} className="choice">
                  <input type="checkbox" checked={mine.fields[field.id] === true} disabled={working} onChange={(event) => onToggle(field.id, event.target.checked)} />
                  <span>{field.label}</span>
                </label>
              ))}
              <p className="buy-form__hint">Выбор для карточки заботы учитывается в итоге первого месяца. Материал для будущей книги можно выбрать уже сейчас; сама книга пока не готова.</p>
            </div>
          )}
          <button type="button" className="button button--ghost" disabled={working} onClick={onEdit}>Изменить мой ответ</button>
        </section>
        <section className="tc-paper stack">
          <p className="eyebrow">{partnerName}{partner.edited ? " · изменено" : ""}</p>
          {partner.fields && <AnswerTexts fields={card.fields} values={partner.fields} />}
        </section>
      </ReplyOpening>
      <section className="tc-paper stack">
        <p className="eyebrow">Маленький шаг для двоих</p>
        <p className="tc-flow">{card.jointAction}</p>
        <label className="choice">
          <input type="checkbox" checked={alreadyDone || doneIntent} disabled={alreadyDone || working} onChange={(event) => onDoneIntent(event.target.checked)} />
          <span>Сделали вместе</span>
        </label>
        <p className="buy-form__hint">Отметка сохранится после нажатия «Продолжить». Если пока не сделали — можно идти дальше без неё.</p>
        {partner.done && <p className="muted">Отметка {partnerName}: действие сделано.</p>}
      </section>
      <button type="button" className="button button--block" disabled={working} onClick={onContinue}>Продолжить</button>
    </div>
  );
}

export function SkippedPanel({ card, working, onContinue }: { card: CardView; working: boolean; onContinue: () => void }) {
  return (
    <div className="stack">
      <section className="tc-paper stack">
        <p className="eyebrow">Можно идти дальше</p>
        <h3 className="display tc-sub">Карточка пропущена</h3>
        <p>Карточка закрыта для вас обоих. Ответы друг другу не откроются.</p>
        {card.mine && (
          <div className="stack">
            <p className="eyebrow">Только вам</p>
            <AnswerTexts fields={card.fields} values={card.mine.fields} />
          </div>
        )}
      </section>
      <button type="button" className="button button--block" disabled={working} onClick={onContinue}>Продолжить</button>
    </div>
  );
}

export function LockedPanel({ price, expired, children }: { price: string; expired: boolean; children: ReactNode }) {
  return (
    <section className="tc-paywall" aria-labelledby="tc-paywall-title">
      {!expired && <GoalOnView goal="together_offer_view" targetId="tc-paywall-title" />}
      <div className="tc-paywall-intro">
        <p className="eyebrow">{expired ? "Срок доступа завершён" : "Вводные карточки позади"}</p>
        <h3 id="tc-paywall-title" className="display tc-sub">{expired ? "Продлите время вдвоём" : "Продолжите вдвоём"}</h3>
        <p>{expired ? "Вернитесь к маршруту с текущей карточки. История ваших разговоров остаётся с вами." : "Откройте основной маршрут и продолжайте узнавать друг друга."}</p>
      </div>
      <ul className="tc-paywall-benefits">
        <li>Новые вопросы и мини-свидания</li>
        <li>Ответы открываются после участия обоих</li>
        <li>Общая история пройденных карточек</li>
      </ul>
      <div className="tc-paywall-offer">
        <div className="tc-paywall-price"><strong>{price}</strong><span>30 дней на двоих</span></div>
        <p>Платит один — доступ открыт обоим. Разовая оплата, без автопродления.</p>
        {children}
      </div>
      <p className="tc-paywall-note">Не готовы сейчас? Вернитесь позже: история пройденных карточек остаётся доступной.</p>
      <details className="tc-details">
        <summary>Что вас ждёт дальше</summary>
        <SeasonRoadmap compact />
      </details>
    </section>
  );
}

// Месяц ещё не открылся: доступ есть, но накоплено меньше оплаченного времени, чем нужно этому месяцу
export function MonthLockedPanel({ lock }: { lock: Extract<CardLockView, { kind: "month" }> }) {
  return (
    <section className="tc-paper stack">
      <h3 className="display tc-sub">{lockTitle(lock)}</h3>
      <p>Каждый месяц открывается, когда у вас накопилось 30 дней оплаченного доступа: у каждой темы есть время на разговоры и свидания.</p>
      <p className="muted">Пока можно вернуться к прошлым карточкам в истории или повторить любимое свидание.</p>
      <details className="tc-details">
        <summary>О чём будет этот месяц</summary>
        <SeasonRoadmap from={lock.month} compact />
      </details>
    </section>
  );
}

export function EndPanel({ total }: { total: number }) {
  return (
    <section className="tc-paper stack">
      <p className="eyebrow">{total} карточек позади</p>
      <h3 className="display tc-sub" tabIndex={-1} data-card-heading>Вы прошли этот маршрут</h3>
      <p>Вы прошли первые полгода. В истории остались ваши ответы и пропуски, а продолжение мы готовим.</p>
    </section>
  );
}
