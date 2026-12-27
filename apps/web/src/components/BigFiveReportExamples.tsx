import Image from "next/image";
import styles from "./BigFiveReportExamples.module.css";

// Реальные опубликованные примеры интерфейса, не персональные данные текущего пользователя.
export function BigFiveReportExamples() {
  return (
    <details className={styles.examples}>
      <summary>Как выглядит полный разбор <span aria-hidden="true">+</span></summary>
      <p>Примеры оформления. Текст твоего разбора будет основан на твоём результате.</p>
      <div className={styles.pages}>
        <a href="/pricing/portrait-example-v1.webp" target="_blank" rel="noopener noreferrer">
          <Image src="/pricing/portrait-example-v1.webp" alt="Пример страницы портрета личности" width={1124} height={1328} sizes="(max-width: 640px) 80vw, 320px" />
          <span>Портрет · открыть крупнее ↗</span>
        </a>
        <a href="/pricing/life-example-v1.webp" target="_blank" rel="noopener noreferrer">
          <Image src="/pricing/life-example-v1.webp" alt="Пример жизненной ситуации в разборе" width={554} height={672} sizes="(max-width: 640px) 80vw, 320px" />
          <span>В жизни · открыть крупнее ↗</span>
        </a>
      </div>
    </details>
  );
}
