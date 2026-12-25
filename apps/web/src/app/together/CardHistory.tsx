"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mergeHistory, type CardFailure, cardFailure, type HistoryItem } from "@/lib/together-cards-view";
import { readHistory } from "./client";
import { ConfirmDialog } from "./ConfirmDialog";
import { AnswerTexts } from "./CardPanels";
import type { CardFieldView } from "@/lib/together-cards-view";

const legacyFields: CardFieldView[] = [{ id: "answer", type: "short_text", label: "Ответ", required: false }];

type Props = { partnerName: string; onFailure: (failure: CardFailure) => void; refreshKey: string };

// Сколько карточек в истории и что в ней, решает сервер; просмотр истории ничего не отмечает просмотренным
export function CardHistory({ partnerName, onFailure, refreshKey }: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [reading, setReading] = useState<HistoryItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestId = useRef(0);
  const load = useCallback(async (before?: number) => {
    const request = ++requestId.current;
    setLoading(true);
    setError(null);
    const result = await readHistory(before);
    if (request !== requestId.current) return;
    setLoading(false);
    if (!result.ok) {
      const failure = cardFailure(result.status, result.body.error ?? "");
      if (failure.kind === "none") setError(failure.text);
      else onFailure(failure);
      return;
    }
    setItems((current) => mergeHistory(before === undefined ? [] : (current ?? []), result.body.items));
    setNext(result.body.next);
  }, [onFailure]);

  // Если история открыта, обновляем её после нового итога или сохранённой правки.
  // При закрытии не меняем карточки и не выполняем фоновое чтение.
  useEffect(() => {
    if (open) void load();
    return () => { requestId.current += 1; };
  }, [open, refreshKey, load]);

  const toggle = () => setOpen((current) => !current);

  return (
    <section className="stack">
      <button type="button" className="button button--ghost" aria-expanded={open} onClick={toggle}>
        {open ? "Скрыть историю" : "История карточек"}
      </button>
      {open && (
        <div className="stack">
          {items?.length === 0 && (
            <p className="muted">История ещё впереди. Здесь появятся раскрытые и пропущенные карточки.</p>
          )}
          {items?.map((item) => (
            <button key={item.id} type="button" className="tc-history-item" onClick={() => setReading(item)}>
              <span className="eyebrow">
                Карточка {item.position} · {item.outcome === "revealed" ? "ответы открыты" : "пропущена"}
              </span>
              <span className="tc-history-item__title">{item.title}</span>
              <span className="muted">{item.prompt}</span>
            </button>
          ))}
          {loading && <p className="muted" role="status">Загружаем историю…</p>}
          {error && <><p className="error" role="alert">{error}</p><button type="button" className="button button--ghost" onClick={() => void load()}>Повторить загрузку истории</button></>}
          {next !== null && !loading && (
            <button type="button" className="button button--ghost" onClick={() => void load(next)}>Показать ещё</button>
          )}
        </div>
      )}
      {reading && (
        <ConfirmDialog title={reading.title} confirmLabel="Закрыть" onClose={() => setReading(null)}>
          <p className="lead">{reading.prompt}</p>
          {reading.outcome === "skipped" && <p>Карточка пропущена. Ответы друг другу не открылись.</p>}
          {reading.mine && (reading.fields ?? legacyFields).some((field) => field.type === "short_text" && typeof reading.mine?.fields[field.id] === "string") && (
            <div>
              <p className="eyebrow">{reading.outcome === "revealed" ? "Ваш ответ" : "Только вам"}</p>
              <AnswerTexts fields={reading.fields ?? legacyFields} values={reading.mine.fields} />
            </div>
          )}
          {reading.outcome === "revealed" && reading.partner.fields && (reading.fields ?? legacyFields).some((field) => field.type === "short_text" && typeof reading.partner.fields?.[field.id] === "string") && (
            <div>
              <p className="eyebrow">
                {partnerName}
                {reading.partner.edited ? " · изменено" : ""}
              </p>
              <AnswerTexts fields={reading.fields ?? legacyFields} values={reading.partner.fields} />
            </div>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
