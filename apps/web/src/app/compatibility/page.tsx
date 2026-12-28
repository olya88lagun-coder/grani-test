import { compatibilityScore, COMPATIBILITY_LEVELS, formatRub, PRODUCT_PRICES, RESOURCE_TRAITS, SIMILARITY_TRAITS, TOGETHER_PERIOD_DAYS, TOGETHER_PRICE_KOPECKS } from "@grani/core";
import { compatibilityTexts, SELF_ITEMS, TRAIT_LABELS } from "@grani/content";
import { getLibrary } from "@grani/content/data";
import Link from "next/link";
import styles from "./compatibility.module.css";
import { PartnerGuessClient } from "./PartnerGuessClient";
import { ScrollPairHero } from "./ScrollPairHero";
import { GemPortrait } from "@/components/GemPortrait";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { PairProductsCompare } from "@/components/PairProductsCompare";
import { GoalOnView } from "@/components/GoalOnView";
import { GoalLink } from "@/components/GoalLink";
import { TestCta } from "@/components/TestCta";
import { PAIR_GUIDE_CONTENTS } from "@/lib/pair-guide";
import { faqJsonLd, publicMetadata, SITE_URL, webPageJsonLd } from "@/lib/seo";

const DESCRIPTION = "Узнайте, насколько вы совместимы по пяти чертам Big Five. Бесплатный онлайн-тест для двоих: каждый отвечает сам, около 10 минут.";
const TITLE = "Тест на совместимость для двоих онлайн бесплатно";
const PATH = "/compatibility";

const COVER = { url: "/images/articles/13-sovmestimost-par.webp", width: 1600, height: 900, alt: "Два человека среди изумрудных кристаллов и золотых нитей света" };
export const metadata = publicMetadata({ title: TITLE, description: DESCRIPTION, path: PATH, image: COVER });

// Вымышленные профили; индекс считается той же функцией, что и на реальной карте.
const DEMO_A = { openness: 72, conscientiousness: 82, extraversion: 42, agreeableness: 76, stability: 78 };
const DEMO_B = { openness: 82, conscientiousness: 39, extraversion: 54, agreeableness: 84, stability: 75 };
const DEMO_SCORE = compatibilityScore(DEMO_A, DEMO_B);
const DEMO_TRAITS = ["openness", "conscientiousness", "extraversion", "agreeableness", "stability"] as const;

// Ответы пересказывают то, что страница уже обещает выше: так вопросы и разметка не расходятся с продуктом.
const FAQ = [
  {
    question: "Можно ли проверить совместимость, если партнёр не хочет проходить тест?",
    answer: "Нет. Пара создаётся только с согласия партнёра: он проходит тот же тест и соглашается показать результат. Без этого сравнение не строится.",
  },
  {
    question: "Сколько времени занимает тест на совместимость?",
    answer: "Около 10 минут на каждого: 50 утверждений о привычном поведении по модели «Большая пятёрка». Сначала тест проходите вы, затем партнёр по ссылке-приглашению.",
  },
  {
    question: "Что в тесте на совместимость бесплатно?",
    answer: "Бесплатно видны типы обоих партнёров, процент совместимости и то, из чего он сложился. Подробный разбор пары — по желанию: одна оплата открывает его обоим, платит один.",
  },
  {
    question: "Можно ли верить проценту совместимости?",
    answer: "Это авторский индекс «Граней», рассчитанный по пяти чертам, а не научно установленная вероятность успешных отношений. Он помогает заметить сходства и различия, но не определяет силу чувств.",
  },
  { question: "Можно ли пройти тест на совместимость на расстоянии?", answer: "Да. Каждый отвечает со своего устройства, когда удобно. После первого теста отправьте партнёру личную ссылку-приглашение." },
  { question: "Можно ли отвечать по очереди, если мы сейчас вместе?", answer: "Да, прохождение не обязано быть одновременным. Каждый отвечает самостоятельно, за себя, через свой аккаунт при сохранении результата. Отдельного гостевого режима на одном телефоне пока нет." },
  { question: "Нужно ли регистрироваться?", answer: "Свои результаты теста Big Five вы увидите без входа. Чтобы сохранить результат, пригласить партнёра и создать общую карту, нужен вход через VK ID у каждого." },
  { question: "Что делать, если процент совместимости низкий?", answer: "Он не означает, что отношения обречены. Обсудите различия, потребности и ожидания. Индекс не оценивает качество отношений и не заменяет профессиональную консультацию." },
  { question: "Чем тест отличается от совместимости по именам и дате рождения?", answer: "Здесь сравниваются реальные самоописания обоих по пяти чертам личности, а не имена, даты рождения или знаки зодиака." },
] as const;

const labels = (traits: readonly (keyof typeof TRAIT_LABELS)[]) => traits.map((trait) => TRAIT_LABELS[trait].toLowerCase()).join(", ");

// Новому человеку — начать с теста; тому, кто уже прошёл, — сразу к блоку приглашения на своём результате
function PairActions() {
  return (
    <div className="row pair-actions">
      <Link className="button" href="/test?to=pairs">
        Пройти тест бесплатно <span aria-hidden="true">→</span>
      </Link>
      <GoalLink className="button button--ghost" href="/me?to=pairs" goal="pair_invite_click">
        Уже прошли — позвать партнёра
      </GoalLink>
    </div>
  );
}

export default function CompatibilityPage() {
  const library = getLibrary();
  const price = formatRub(PRODUCT_PRICES.pair);
  const { id, text } = SELF_ITEMS.find(({ id }) => id === "ipip-11")!;
  return (
    <main className={`inner-page ${styles.page}`} data-night-entry>
      <GoalOnView goal="pair_landing_view" />
      <article>
        <div data-pair-scroll-section>
        <section className={styles.hero} data-band="night" data-palette="pair">
        <div className={styles.art} aria-hidden="true">
          <picture>
            <source media="(max-width: 759px)" srcSet="/home/hero-night-mobile.webp" />
            <img src="/home/hero-night-desktop.webp" alt="" width={2400} height={1200} fetchPriority="high" />
          </picture>
        </div>
        <div className={styles.wrap}>
        <Breadcrumbs items={[{ name: "Совместимость пары", path: "/compatibility" }]} />
        <header className={styles.intro}>
          <div className="inner-intro__copy">
            <h1 id="pair-compatibility-title" className="display">Тест на совместимость для двоих</h1>
            <p className="lead">Насколько вы совместимы по характеру? Сравните пять черт Big Five, узнайте, в чём вы похожи и о чём стоит поговорить.</p>
            <ul className={styles.heroFacts} aria-label="Условия теста"><li>Отвечают оба</li><li>10 минут каждому</li><li>Результат бесплатно</li></ul>
            <PairActions />
            <p className={styles.heroNote}>Каждый проходит самостоятельно, в удобное время. Для общей карты понадобится вход через VK ID.</p>
          </div>
          <ScrollPairHero className={styles.heroScene}>
            <div className={styles.heroStones} aria-hidden="true">
              <span className={styles.heroOrbit} />
              <span className={styles.heroStone}><GemPortrait dir="ppmp" size={224} priority /></span>
              <span className={styles.heroStone}><GemPortrait dir="ppmp" size={224} priority /></span>
              <span className={styles.heroContact}>✧</span>
            </div>
            <p className={styles.percent}>{DEMO_SCORE}%<span>пример · индекс сочетания профилей</span><span>Не прогноз отношений.</span><Link href="#pair-demo">Посмотреть пример результата ↓</Link></p>
          </ScrollPairHero>
        </header>
        </div>
        </section>
        <div className={styles.content}>

        <section className={styles.how} aria-labelledby="pair-how">
          <h2 id="pair-how">Как это работает</h2>
          <ol className={styles.steps}>
            <li><span aria-hidden="true">01</span><h3>Ответьте за себя</h3><p>50 утверждений, около 10 минут. Свой профиль виден сразу.</p></li>
            <li><span aria-hidden="true">02</span><h3>Позовите партнёра</h3><p>Войдите через VK ID, сохраните результат и отправьте личную ссылку. Партнёр отвечает сам.</p></li>
            <li><span aria-hidden="true">03</span><h3>Сравните характеры</h3><p>После согласия обоих увидите типы, пять шкал и индекс сочетания — бесплатно.</p></li>
          </ol>
          <p className={styles.note}>Без согласия партнёра пара не создаётся. Выйти можно в любой момент: страница пары и разбор скроются у обоих.</p>
        </section>
        <section id="pair-demo" className={styles.demo} data-band="night" data-palette="pair" aria-labelledby="pair-demo-heading">
          <div className={styles.demoIntro}>
            <p className="eyebrow">Демо · вымышленные профили</p>
            <h2 id="pair-demo-heading">Так выглядит результат для двоих</h2>
            <p>Не просто число: сравните пять черт обоих партнёров и узнайте, какие различия можно обсудить.</p>
            <div className={styles.demoIndex}><strong>{DEMO_SCORE}%</strong><span>Индекс сочетания профилей<br />Не оценка качества отношений</span></div>
            <div className={styles.demoInsight}><h3>Например, планы и привычки</h3><p>У одного выше склонность к планированию, у другого — к гибкости. Это не недостаток: полезно обсудить, что планировать заранее, а что решать по настроению.</p></div>
            <Link className="button" href="/test?to=pairs">Получить свой результат →</Link>
          </div>
          <div className={styles.demoChart}>
            <div className={styles.demoLegend}><span>● Партнёр 1</span><span>● Партнёр 2</span></div>
            {DEMO_TRAITS.map(trait => <div className={styles.demoRow} key={trait}>
              <h3>{TRAIT_LABELS[trait]}</h3>
              {([DEMO_A[trait], DEMO_B[trait]] as const).map((value, i) => <div className={styles.demoBar} key={i}><span aria-hidden="true" style={{ width: `${value}%` }} /><span aria-label={`Партнёр ${i + 1}: ${value} из 100`}>{value}</span></div>)}
            </div>)}
            <p className={styles.demoCaption}>Баллы по каждой черте: от 0 до 100. Это пример, не ваши результаты.</p>
          </div>
        </section>
        </div>
        </div>
        <div className={`${styles.content} ${styles.guessWrap}`}>
        <PartnerGuessClient item={{ id, text }} inviteHref="/me?to=pairs" />
        </div>
        <section className={`${styles.report} stack`} data-band="night" data-palette="pair" aria-labelledby="pair-report-inside">
        <div className={styles.wrap}>
          <p className="eyebrow">Разбор пары</p>
          <h2 id="pair-report-inside">Карта вашей пары — инструкция друг к другу</h2>
          <p className={styles.hook}>От понимания характеров — к конкретным разговорам и договорённостям. Откройте одну карту на двоих, без подписки.</p>
          <div className={styles.offer}>
            <div className={styles.panel}>
              <h3>Бесплатно</h3>
              <ul className={styles.checks}>
                <li>Типы обоих</li>
                <li>Процент совместимости</li>
                <li>Из чего сложился процент</li>
                <li>Пять шкал обоих партнёров</li>
              </ul>
            </div>
            <div className={`${styles.panel} ${styles.panelPaid}`} aria-labelledby="pair-price-title">
              <div className={styles.paidHead}><h3 id="pair-price-title">Разбор пары</h3><p className={styles.priceTag}>{price}</p></div>
              <p className={styles.offerNote}>Разовая оплата · доступ у обоих</p>
              <ol className={styles.sections} aria-label="Разделы интерактивной карты пары">
                {PAIR_GUIDE_CONTENTS.map((item, index) => (
                  <li key={item.id}><span aria-hidden="true">{index + 1}</span><div><h4>{item.title}</h4><p>{[
                    "Близкие черты и различия, с которых можно начать разговор.",
                    "Общий контекст ваших профилей; сами шкалы остаются бесплатными.",
                    "Быт, деньги, отдых, близость и поддержка. Восемь вопросов с раскрытием ответов после публикации обоими.",
                    "Возможная потребность и пример бережной формулировки для выбранной ситуации.",
                    "Четыре шага: выбрать время, назвать факт, услышать друг друга и договориться о маленьком действии.",
                    "Личные черновики, общие предложения и подтверждение каждым одной версии. Правка сбрасывает подтверждения.",
                    "Персональная карта в PDF. Готовый дополнительный разбор войдёт в файл; раскрытые ответы — по вашему выбору.",
                  ][index]}</p></div></li>
                ))}
              </ol>
              <div className={styles.paidExample}><p className="eyebrow">Пример подсказки из карты</p><h4>Когда вы спорите</h4><p>«Я хочу разобраться вместе. Поговорим сейчас или вернёмся к этому через полчаса?»</p><p>В карте вы сможете обсудить ситуации, сравнить ответы и сохранить согласованные решения.</p></div>
            </div>
          </div>
          <PairActions />
          <p className={styles.facts}>Одна оплата открывает разбор обоим, платит один. Разовая покупка без подписки. Интерактивная карта доступна после подтверждения оплаты; дополнительный текст готовится отдельно. Чек самозанятого приходит на почту. Условия возврата — в <Link href="/offer">оферте</Link>.</p>
          <p className={styles.facts}>Для сохранения личных ответов нужно отдельное согласие. Базовая карта и её PDF доступны без него. Подсказки по Big Five — гипотезы для обсуждения, а не прогноз успеха пары.</p>
        </div>
        </section>
        <div className={styles.content}>

        <section className={styles.more} aria-label="Как считается совместимость">
          <h2 className={styles.sectionTitle}>Как считается совместимость</h2>
          <p className={styles.methodNote}>Индекс «Граней» состоит из двух равных частей: ресурса пары и похожести профилей. Это авторский показатель для обсуждения, а не валидированный прогноз отношений. <Link href="/about">О методике Big Five</Link>.</p>
          <details>
            <summary>Из чего складывается процент</summary>
            <ul className="formula">
              <li>
                <img className="formula__icon" src="/home/hero-crystal.webp" alt="" width={908} height={1062} />
                <strong>Ресурс пары</strong> — {labels(RESOURCE_TRAITS)} обоих. Чем они выше, тем легче договариваться и переживать трудности.
              </li>
              <li>
                <svg className="formula__icon formula__icon--venn" viewBox="0 0 64 40" aria-hidden="true">
                  <circle cx="24" cy="20" r="16" />
                  <circle cx="40" cy="20" r="16" />
                </svg>
                <strong>Похожесть</strong> — насколько близки ваши {labels(SIMILARITY_TRAITS)}. В этих чертах похожие люди обычно понимают
                друг друга без объяснений.
              </li>
            </ul>
          </details>
          <details>
            <summary>Пять уровней совместимости</summary>
            <ol className={styles.levels}>
              {COMPATIBILITY_LEVELS.map(({ min, level }) => {
                const texts = compatibilityTexts(library, level);
                return (
                  <li key={level}>
                    <p className={styles.levelPercent}>от {min}%</p>
                    <div><h4>{texts.phrase}</h4><p>{texts.text}</p></div>
                  </li>
                );
              })}
            </ol>
          </details>
        </section>

        <section className={styles.more} aria-label="Тест на тип привязанности">
          <p>
            Сравнение черт помогает обсудить повседневные привычки. Для разговора о близости, ссорах и дистанции попробуйте <Link href="/privyazannost">тест на тип привязанности</Link> — около пяти минут, без регистрации.
          </p>
        </section>

        <section className={`${styles.more} ${styles.faq}`} aria-labelledby="pair-faq">
          <h2 id="pair-faq" className={styles.sectionTitle}>Частые вопросы о совместимости</h2>
          {FAQ.map((item) => (
            <details key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </section>

        <section aria-labelledby="pair-guides">
          <h2 id="pair-guides" className={styles.sectionTitle}>Совместимость по характеру: полезные материалы</h2>
          <ul className={styles.guides}>
            <li><Link href="/articles/test-sovmestimosti-dlya-dvoikh"><h3>Как пройти тест вдвоём <span aria-hidden="true">→</span></h3><p>Что нужно для сравнения, как пригласить партнёра и понять результат.</p></Link></li>
            <li><Link href="/articles/sovmestimost-tipov"><h3>Совместимость типов личности <span aria-hidden="true">→</span></h3><p>Что можно узнать по типам и почему конкретные баллы важнее ярлыков.</p></Link></li>
            <li><Link href="/articles/sovmestimost-par"><h3>Как характеры влияют на отношения <span aria-hidden="true">→</span></h3><p>Пять черт как повод обсудить совместные привычки и ожидания.</p></Link></li>
          </ul>
        </section>

        <PairProductsCompare
          headingId="pair-products"
          current="compatibility"
          prices={{ compatibility: price, together: `${formatRub(TOGETHER_PRICE_KOPECKS)} за ${TOGETHER_PERIOD_DAYS} дней` }}
        />

        <p className="muted">Процент — повод поговорить о том, как вы устроены, а не приговор отношениям.</p>
        <TestCta title="Начните с себя" pairIntent />
        </div>
        <JsonLd data={{ ...webPageJsonLd({ title: TITLE, description: DESCRIPTION, path: PATH }), primaryImageOfPage: `${SITE_URL}${COVER.url}` }} />
        <JsonLd data={faqJsonLd(FAQ)} />
      </article>
    </main>
  );
}
