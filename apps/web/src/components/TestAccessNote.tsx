import styles from "./TestAccessNote.module.css";

export function TestAccessNote({ compact = false }: { compact?: boolean } = {}) {
  return (
    <p className={`${styles.note} test-access-note`}>
      {compact
        ? "Тип и пять шкал — сразу. VK ID нужен только для сохранения, друзей, карточки или покупки разбора."
        : "Результат видно сразу. Чтобы сохранить его, поделиться карточкой, позвать друзей или купить разбор, войди через VK ID."}
    </p>
  );
}
