import { METHOD_SOURCES, typeCodeToDir } from "@grani/content";
import { formatRub, PRODUCT_PRICES, typeCodeOf, typeName } from "@grani/core";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { SourceList } from "@/components/SourceList";
import { TestCta } from "@/components/TestCta";
import { gemAssetDir, gemAssetPath } from "@/lib/gem-assets";
import { faqJsonLd, publicMetadata, traitPath, webPageJsonLd } from "@/lib/seo";
import { traitPageTitle } from "@/lib/seo-pages";

import styles from "./big-five.module.css";

const TITLE = "Тест Big Five бесплатно — 50 вопросов на русском";
const DESCRIPTION =
  "Пройди тест «Большая пятёрка»: 50 утверждений, около 10 минут. Тип личности и пять шкал — сразу и бесплатно. Сохранить результат можно через вход с VK ID.";
const PATH = "/big-five-test";

export const metadata = publicMetadata({ title: TITLE, description: DESCRIPTION, path: PATH });

const FACTS = ["50 утверждений", "≈ 10 минут", "бесплатно", "на русском языке"] as const;

const TRAIT_LINKS = [
  ["openness", "Открытость к новому"],
  ["conscientiousness", "Добросовестность"],
  ["extraversion", "Экстраверсия"],
  ["agreeableness", "Доброжелательность"],
  ["stability", "Эмоциональная устойчивость"],
] as const;

const EXAMPLE_SCORES = { openness: 88, conscientiousness: 43, extraversion: 75, agreeableness: 83, stability: 68 };
const EXAMPLE_TYPE = typeCodeOf(EXAMPLE_SCORES);
const ACCESS_NOTE = "Начать можно без регистрации: тип и шкалы видно сразу. Чтобы сохранить результат, поделиться или купить разбор, понадобится VK ID.";

// У каждой черты свой смысл — не один абзац с подменой названия
const TRAIT_TEXTS: Readonly<Record<(typeof TRAIT_LINKS)[number][0], string>> = {
  openness:
    "Воображение, любознательность и интерес к новому. Высокая открытость тянет к идеям, искусству и непривычным способам смотреть на вещи; низкая — к практичности и проверенному, что тоже сила там, где нужна надёжность.",
  conscientiousness:
    "Самодисциплина, организованность и доведение дел до конца. Высокая добросовестность — это планы, списки и сдержанное слово; низкая — гибкость и спонтанность, но дедлайны и рутина даются труднее.",
  extraversion:
    "Откуда берётся энергия. Экстраверты заряжаются от людей, движения и новых впечатлений; интроверты восстанавливаются в тишине и глубоких разговорах один на один — это не то же самое, что застенчивость.",
  agreeableness:
    "Эмпатия, доверие и стиль в конфликтах. Высокая доброжелательность ищет согласие и легко уступает; низкая — прямота и готовность отстаивать свою позицию, даже если это кому-то неудобно.",
  stability:
    "Как ты реагируешь на стресс и как быстро восстанавливаешься. Высокая устойчивость — спокойствие под давлением; низкая — более острые переживания и тревога, но вместе с ними тонкая чувствительность к себе и другим.",
};

function TestButton({ label = "Пройти тест бесплатно" }: { label?: string }) {
  return (
    <p>
      <Link className="button" href="/test">
        {label} <span aria-hidden="true">→</span>
      </Link>
    </p>
  );
}

const FAQ = [
  {
    question: "Что такое тест Big Five?",
    answer: "Это опросник по модели «Большая пятёрка», который описывает личность через пять широких черт, а не через диагнозы или оценку человека.",
  },
  {
    question: "Сколько времени занимает тест?",
    answer: "Обычно около 10 минут: нужно ответить на 50 коротких утверждений о привычном поведении и восприятии себя.",
  },
  {
    question: "Можно ли пройти тест бесплатно?",
    answer: "Да. В «Гранях» бесплатный результат показывает тип, пять шкал и карточку, которой можно поделиться.",
  },
  {
    question: "Это тест характера?",
    answer: "Да, в бытовом смысле: он описывает устойчивые черты характера — открытость, добросовестность, экстраверсию, доброжелательность и эмоциональную устойчивость, — но не ставит оценок и диагнозов.",
  },
  {
    question: "Покажет ли тест, интроверт я или экстраверт?",
    answer: "Покажет, где ты на шкале экстраверсии. Это не выбор из двух вариантов: многие оказываются ближе к середине, и такой результат тоже нормален.",
  },
  {
    question: "Чем Big Five отличается от MBTI?",
    answer: "Big Five измеряет выраженность черт по шкалам. MBTI делит людей на типы, поэтому эти системы нельзя напрямую приравнивать друг к другу.",
  },
  {
    question: "Нужно ли регистрироваться?",
    answer: ACCESS_NOTE,
  },
  {
    question: "Можно ли пройти тест «Большая пятёрка» онлайн бесплатно?",
    answer: "Да. В «Гранях» опросник Большой пятёрки содержит 50 утверждений на русском языке. Тип личности и пять шкал доступны бесплатно сразу после ответов; подробный разбор можно купить отдельно.",
  },
  {
    question: "Можно ли пройти повторно?",
    answer: "Да, но лучше отвечать по обычному поведению за последние месяцы, а не под настроение одного дня.",
  },
] as const;

export default function BigFiveTestPage() {
  return (
    <main className={`inner-page ${styles.page}`} data-night-entry>
      <section className={styles.night} data-band="night">
      <div className={`page page--wide ${styles.nightInner}`}>
        <Breadcrumbs items={[{ name: "Тесты", path: "/tests" }, { name: "Тест Big Five", path: PATH }]} />
        <section className={styles.hero} aria-labelledby="big-five-title">
          <div className={styles.copy}>
            <p className="home-kicker">Big Five · OCEAN · IPIP-50</p>
            <h1 id="big-five-title" className={styles.title}>
              Тест Big Five — Большая пятёрка личности
            </h1>
            <p className="lead">Бесплатно, 50 утверждений, около 10 минут. В результате — профиль по пяти чертам и один из 16 типов «Граней».</p>
            <div className={styles.actions}>
              <Link className="button button--lg" href="/test" aria-describedby="big-five-access">
                Пройти тест бесплатно <span aria-hidden="true">→</span>
              </Link>
              <p id="big-five-access" className={styles.accessNote}>{ACCESS_NOTE}</p>
            </div>
          </div>
          <article className={styles.preview} aria-label="Пример результата теста">
            <div className={styles.art}>
              <Image src={gemAssetPath(gemAssetDir(typeCodeToDir(EXAMPLE_TYPE)))} alt="" width={170} height={170} loading="eager" />
            </div>
            <p className={styles.example}>Пример результата</p>
            <h2>{typeName(EXAMPLE_TYPE, null)}</h2>
            <span>Быстро загорается новыми идеями, заряжается общением и вдохновляет окружающих.</span>
            <div className="home-result-card__scales">
              {TRAIT_LINKS.map(([trait, label]) => (
                <div className="home-scale" key={trait}>
                  <div>
                    <span>{label}</span>
                    <b>{EXAMPLE_SCORES[trait]} / 100</b>
                  </div>
                  <i aria-hidden="true">
                    <span style={{ width: `${EXAMPLE_SCORES[trait]}%` }} />
                  </i>
                </div>
              ))}
            </div>
          </article>
        </section>

        <ul className={styles.facts} aria-label="Кратко о тесте">
          {FACTS.map((fact) => <li key={fact}>{fact}</li>)}
        </ul>
      </div>
      </section>
      <div className={`page page--wide ${styles.container}`}>

        <section className={styles.reading} aria-labelledby="what-shows">
          <h2 id="what-shows">Что измеряет тест: пять черт Big Five</h2>
          <p>
            «Большая пятёрка» описывает личность не типом-ярлыком, а пятью шкалами. У каждой два полюса, и сильные стороны есть на любом из них — важно не «сколько баллов хорошо», а как черта проявляется именно у тебя.
          </p>
          <div className={styles.traits}>
            {TRAIT_LINKS.map(([trait, label]) => (
              <article className={styles.trait} key={trait}>
                <h3>{label}</h3>
                <div>
                  <p>{TRAIT_TEXTS[trait]}</p>
                  <p className="row">
                    <Link href={traitPath(trait, "high")}>{traitPageTitle(trait, "high")}</Link>
                    <Link href={traitPath(trait, "low")}>{traitPageTitle(trait, "low")}</Link>
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className={styles.reading}><TestButton label="Узнать свои пять черт" /></div>

        <section className={styles.reading} aria-labelledby="how-it-works">
          <h2 id="how-it-works">Как считается результат</h2>
          <p>
            Основа теста — IPIP-50: 50 утверждений из открытого банка International Personality Item Pool. По каждой из пяти черт есть прямые и обратные утверждения, поэтому итог меньше зависит от привычки соглашаться со всем подряд. Подробнее — <Link href="/articles/ipip-50">как устроен опросник IPIP-50</Link> и <Link href="/articles/big-five">что означает модель «Большая пятёрка»</Link>.
          </p>
          <p>
            После прохождения четыре черты складываются в один из <Link href="/types">16 типов «Граней»</Link>, а эмоциональная устойчивость уточняет, спокойный или чувствительный оттенок у результата. Это не медицинская оценка и не психологическое заключение.
          </p>
        </section>

        <section className={styles.reading} aria-labelledby="what-you-get">
          <h2 id="what-you-get">Что входит в бесплатный результат</h2>
          <ul>
            <li>пять шкал личности с понятной расшифровкой;</li>
            <li>тип «Граней» и короткое описание сильных сторон;</li>
            <li>зоны роста без обесценивания и диагнозов;</li>
            <li>карточку результата, которой можно поделиться;</li>
            <li>сравнение самооценки с тем, как тебя видят друзья, после ответов как минимум трёх друзей.</li>
          </ul>
          <p>Перед прохождением можно посмотреть, <Link href="/articles/rezultaty-big-five">как читать результаты Big Five</Link>.</p>
          <TestButton />
        </section>

        <section className={styles.reading} aria-labelledby="full-report">
          <h2 id="full-report">Полный разбор личности</h2>
          <p>
            Если захочешь глубже понять свой профиль, на странице результата можно отдельно купить полный разбор за{" "}
            <strong>{formatRub(PRODUCT_PRICES.full)}</strong>. В нём есть подробный портрет, сильные стороны, слепые зоны и рекомендации для повседневной жизни.
          </p>
          <p><Link href="/pricing#price-full">Что входит в полный разбор личности</Link></p>
        </section>

        <section className={styles.reading} aria-labelledby="accuracy">
          <h2 id="accuracy">Насколько точен тест</h2>
          <p>
            «Большая пятёрка» — самая изученная модель личности в психологии: её черты воспроизводятся в разных странах и довольно устойчивы у взрослых на протяжении лет. IPIP-50 — короткая открытая версия опросника, поэтому она хорошо показывает общий профиль, но не заменяет длинные методики и тем более консультацию специалиста.
          </p>
          <p>
            Точнее всего результат, когда отвечаешь про обычное поведение за последние месяцы, а не про один удачный или трудный день. Подробнее — <Link href="/articles/naskolko-tochen-big-five">о надёжности и ограничениях Big Five</Link> и на странице <Link href="/about">о методике «Граней»</Link>.
          </p>
        </section>

        <section className={styles.reading} aria-labelledby="who">
          <h2 id="who">Кому подходит</h2>
          <p>
            Тем, кто хочет лучше понять себя и свои реакции, выбирает работу или ритм жизни, хочет спокойнее договариваться с близкими или просто любопытно, как описывает личность современная психология. Тест рассчитан на взрослых и не предназначен для диагностики.
          </p>
        </section>

        <section className={styles.reading} aria-labelledby="faq">
          <h2 id="faq">Вопросы о тесте Big Five</h2>
          {FAQ.map((item) => (
            <details className={styles.faq} key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </section>

        <div className={styles.reading}><SourceList sources={METHOD_SOURCES} /></div>
        <TestCta title="Пройти тест Big Five бесплатно" />
        <JsonLd data={webPageJsonLd({ title: TITLE, description: DESCRIPTION, path: PATH })} />
        <JsonLd data={faqJsonLd(FAQ)} />
      </div>
    </main>
  );
}
