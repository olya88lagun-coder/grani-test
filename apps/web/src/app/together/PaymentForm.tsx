"use client";

import Link from "next/link";

type Props = {
  idPrefix: string;
  email: string;
  onEmail: (value: string) => void;
  onSubmit: () => void;
  working: boolean;
  label: string;
  workingLabel?: string;
  ghost?: boolean;
  legal?: boolean;
  error?: string | null;
  status?: string | null;
};

// Одна форма оплаты для экрана «30 дней», продления и закрытой карточки: протокол оплаты этапа 1 не меняется
export function PaymentForm({ idPrefix, email, onEmail, onSubmit, working, label, workingLabel, ghost, legal, error, status }: Props) {
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="stack buy-form">
        <label className="buy-form__label" htmlFor={`${idPrefix}-email`}>Электронная почта для чека</label>
        <input id={`${idPrefix}-email`} className="buy-form__input" type="email" autoComplete="email" maxLength={254} required placeholder="name@example.ru" aria-describedby={`${idPrefix}-email-help`} value={email} onChange={(event) => onEmail(event.target.value)} />
        <p id={`${idPrefix}-email-help`} className="muted tc-payment-help">На этот адрес придёт чек. Укажите почту того, кто оплачивает.</p>
      </div>
      {legal && (
        <p className="muted">
          Данные оплаты относятся к плательщику. Нажимая кнопку, вы соглашаетесь с <Link href="/offer">офертой</Link> и <Link href="/privacy">политикой</Link>.
        </p>
      )}
      {error && <p className="error tc-payment-feedback" role="alert">{error}</p>}
      {status && <p className="muted tc-payment-feedback" role="status">{status}</p>}
      <button type="submit" className={ghost ? "button button--ghost button--block" : "button button--block"} disabled={working}>
        {working && workingLabel ? workingLabel : label}
      </button>
    </form>
  );
}
