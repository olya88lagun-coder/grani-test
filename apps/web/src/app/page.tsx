import { formatRub, PRODUCT_PRICES, TOGETHER_PERIOD_DAYS, TOGETHER_PRICE_KOPECKS, type TypeCode } from "@grani/core";
import { SELF_ITEMS, typeCodeToDir } from "@grani/content";
import { getArticles } from "@grani/content/data";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { GemPortrait } from "@/components/GemPortrait";
import { CountUp, InView } from "@/components/InView";
import { gemAssetDir } from "@/lib/gem-assets";
import { HomeHeader } from "@/components/PublicHeader";
import { TestAccessNote } from "@/components/TestAccessNote";
import { JsonLd } from "@/components/JsonLd";
import { NewYearBanner } from "@/components/NewYearBanner";
import { TrustBlock } from "@/components/TrustBlock";
import { articleDate, firstSentences, publicMetadata, siteJsonLd, typePath } from "@/lib/seo";
import { articleCard } from "@/lib/article-visuals";
import { DeletedNotice } from "./DeletedNotice";
import { HomeTrialClient } from "./HomeTrialClient";
import { HeroCrystalMotion } from "./HeroCrystalMotion";
import styles from "./home-refined.module.css";

// Главная — бренд и продукт «Граней». Запрос «тест Big Five / большая пятёрка» отдан /big-five-test:
// две страницы под один запрос сменяли бы друг друга в выдаче
const HOME_TITLE = "Грани — тесты личности и совместимости онлайн";
const HOME_DESCRIPTION =
  "Бесплатные тесты личности Big Five, темперамента и типа привязанности, совместимость для пары. Узнай себя глубже и открой новые грани отношений.";

const HOME = publicMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" });

// Превью ссылки во ВКонтакте и мессенджерах показывает одну строку — около 40 знаков, поэтому
// для шеринга свой короткий заголовок и живое описание; <title> для поиска остаётся полным
const SHARE_TITLE = "Тест личности «Большая пятёрка» — Грани";
const SHARE_DESCRIPTION = "10 минут и 50 утверждений: твой тип, пять черт и как тебя видят друзья. Бесплатно.";

// absolute — чтобы шаблон «%s — Грани» не повторил название
export const metadata: Metadata = {
  ...HOME,
  title: { absolute: HOME_TITLE },
  openGraph: { ...HOME.openGraph, title: SHARE_TITLE, description: SHARE_DESCRIPTION },
  twitter: { ...HOME.twitter, title: SHARE_TITLE, description: SHARE_DESCRIPTION },
};

const DISCOVERY_LINKS = [
  { href: "/compatibility", title: "Совместимость", description: "Тест для двоих по Big Five", meta: "Для пары" },
  { href: "/privyazannost", title: "Тип привязанности", description: "Как ты строишь близость", meta: "Около 5 минут" },
  { href: "/temperament", title: "Темперамент", description: "Твой ритм и реакции", meta: "Около 4 минут" },
  { href: "/together", title: "Грани. Вдвоём", description: "Вопросы и задания для двоих", meta: "3 бесплатные карточки" },
] as const;

const PAID_DIRECTIONS = [
  {
    title: "Разбор совместимости",
    price: formatRub(PRODUCT_PRICES.pair),
    description: "8 жизненных ситуаций, подсказки для разговора и персональная карта пары в PDF.",
    access: "Разовая покупка · доступ обоим",
    href: "/pricing#price-pair",
    action: "Состав карты пары",
  },
  {
    title: "Личный разбор привязанности",
    price: formatRub(PRODUCT_PRICES.attachment_solo),
    description: "Твои реакции на близость и дистанцию, поведение в ссоре и упражнения на месяц.",
    access: "После бесплатного теста",
    href: "/pricing#price-attachment",
    action: "Состав разбора",
  },
  {
    title: "Грани. Вдвоём",
    price: formatRub(TOGETHER_PRICE_KOPECKS),
    description: "Вопросы, идеи свиданий и общее пространство для разговоров. Основной тест не нужен.",
    access: `${TOGETHER_PERIOD_DAYS} дней · без автопродления`,
    href: "/pricing#price-together",
    action: "Что входит в доступ",
  },
] as const;

const HERO_TRAITS = [
  "Открытость к новому",
  "Экстраверсия",
  "Доброжелательность",
  "Добросовестность",
  "Эмоциональная устойчивость",
] as const;

const FEATURES = [
  { title: "На основе", text: "Big Five", icon: "tree" },
  { title: "Показывает твой", text: "уникальный тип", icon: "person" },
  { title: "5 ключевых черт", text: "личности", icon: "bars" },
  { title: "Как тебя видят", text: "другие", icon: "eye" },
  { title: "Карточка для сторис", text: "чтобы поделиться типом", icon: "share" },
] as const;

const RESULT_TRAITS = [
  { label: "Открытость к новому", value: 87 },
  { label: "Экстраверсия", value: 74 },
  { label: "Доброжелательность", value: 81 },
  { label: "Добросовестность", value: 43 },
  { label: "Эмоциональная устойчивость", value: 68 },
] as const;

const RESULT_NOTES = [
  { title: "Как тебя видят другие", text: "Друзья ценят твою энергию, искренность и умение вдохновлять.", icon: "eye" },
  { title: "Сильные стороны", text: "Любознательность, вдохновение других и быстрая адаптация.", icon: "bolt" },
  { title: "Зоны роста", text: "Иногда берёшь на себя слишком много и доходишь не до конца.", icon: "target" },
] as const;

const TYPES: readonly { code: HomeTypeCode; title: string; tone: string; text: string }[] = [
  { code: "+-++", title: "Искра", tone: "leaf", text: "Энергия. Вдохновение. Новые идеи." },
  { code: "++--", title: "Архитектор", tone: "glass", text: "Структура. Анализ. Результат." },
  { code: "+--+", title: "Мечтатель", tone: "cloud", text: "Воображение. Глубина. Смысл." },
  { code: "-++-", title: "Командир", tone: "pyramid", text: "Лидерство. Уверенность. Движение." },
  { code: "-+++", title: "Опора", tone: "stone", text: "Надёжность. Стабильность. Забота." },
];

type HomeTypeCode = Extract<TypeCode, "+-++" | "++--" | "+--+" | "-++-" | "-+++">;

function HomeTypeGem({ code, size = 180 }: { code: HomeTypeCode; size?: number }) {
  return <GemPortrait dir={gemAssetDir(typeCodeToDir(code))} size={size} />;
}

// Постоянные входы в журнал по основным задачам посетителей, а не по дате публикации.
const HOME_GUIDES = [
  { slug: "test-sovmestimosti-dlya-dvoikh", heading: "Тест на совместимость для двоих" },
  { slug: "mbti-i-socionika", heading: "Big Five, MBTI и соционика" },
  { slug: "kak-menya-vidyat", heading: "Как меня видят другие" },
] as const;

function homeArticles() {
  const articles = getArticles();
  const curated = HOME_GUIDES.flatMap((guide) => {
    const article = articles.find(({ slug }) => slug === guide.slug);
    return article ? [{ ...articleCard(article), heading: guide.heading }] : [];
  });
  // Если материал снят с публикации, заполняем освободившееся место свежей статьёй.
  const rest = articles.filter((article) => !curated.some(({ slug }) => slug === article.slug));
  return [...curated, ...rest.map((article) => ({ ...articleCard(article), heading: article.title }))].slice(0, HOME_GUIDES.length);
}

const SHORT_TEST_CARDS = [
  {
    href: "/privyazannost",
    title: "Тест на тип привязанности",
    description: "Как ты реагируешь на близость и дистанцию в отношениях.",
    duration: "Около 5 минут",
    image: "/attachment/hero-mobile.webp",
    width: 800,
    height: 400,
  },
  {
    href: "/temperament",
    title: "Тест на темперамент",
    description: "Как быстро ты загораешься, сколько общения тебе нужно и как сильно ты переживаешь.",
    duration: "Около 4 минут",
    image: "/home/types-night-mobile.webp",
    width: 900,
    height: 1400,
  },
] as const;

type IconName = (typeof FEATURES)[number]["icon"] | (typeof RESULT_NOTES)[number]["icon"];

function HomeIcon({ name }: { name: IconName }) {
  if (name === "tree") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M16 27V6m0 0 8 8m-8-8-8 8m8 4 6-6m-6 6-6-6" />
      </svg>
    );
  }
  if (name === "person") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="11" r="4" />
        <path d="M8 26c1.4-5.2 4.1-8 8-8s6.6 2.8 8 8" />
      </svg>
    );
  }
  if (name === "bars") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M8 25V14m8 11V7m8 18V11" />
      </svg>
    );
  }
  if (name === "eye") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M4 16s4.5-7 12-7 12 7 12 7-4.5 7-12 7S4 16 4 16Z" />
        <circle cx="16" cy="16" r="3" />
      </svg>
    );
  }
  if (name === "share") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="9" cy="16" r="3" />
        <circle cx="23" cy="8" r="3" />
        <circle cx="23" cy="24" r="3" />
        <path d="m12 14 8-4m-8 8 8 4" />
      </svg>
    );
  }
  if (name === "bolt") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M18 3 8 18h8l-2 11 10-16h-8l2-10Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="8" />
      <path d="M16 4v5m0 14v5m12-12h-5M9 16H4m18.5-8.5L19 11m-6 10-3.5 3.5" />
    </svg>
  );
}

// Контур фотокамня hero-gem.webp в системе 200×200: по нему обрезается блик
const HERO_GEM_OUTLINE = "100,3 183,53 183,142 100,197 17,142 17,53";

function CrystalScene() {
  return (
    <HeroCrystalMotion>
      <svg className="home-crystal__diagram" viewBox="0 0 520 520" aria-hidden="true" focusable="false">
        <circle cx="260" cy="260" r="229" />
        <circle cx="260" cy="260" r="202" />
      </svg>
      <div className={styles.heroFloat}><div className={styles.heroGem}>
        <Image src="/home/hero-gem.webp" width={900} height={900} alt="" loading="eager" fetchPriority="high" sizes="380px" />
        <svg className={styles.sheenLayer} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
          <defs>
            <clipPath id="home-gem-cut"><polygon points={HERO_GEM_OUTLINE} /></clipPath>
            <linearGradient id="home-gem-light" x1="0" x2="1">
              <stop offset="0" stopColor="var(--ink)" stopOpacity="0" />
              <stop offset=".5" stopColor="var(--ink)" stopOpacity=".35" />
              <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g clipPath="url(#home-gem-cut)">
            {[
              "100,3 183,53 126,61 100,94",
              "183,53 183,142 143,121 100,94 126,61",
              "183,142 100,197 100,145 143,121",
              "100,197 17,142 58,123 100,145",
              "17,142 17,53 100,3 76,63 100,94 58,123",
            ].map((points, index) => <polygon key={points} className={styles.heroFacet} points={points} style={{ animationDelay: `${180 + index * 145}ms` }} />)}
            <rect className={styles.sheen} x="-90" y="-40" width="70" height="280" fill="url(#home-gem-light)" />
            <rect className={styles.pointerSheen} x="65" y="-40" width="70" height="280" fill="url(#home-gem-light)" />
          </g>
        </svg>
      </div></div>
    </HeroCrystalMotion>
  );
}

export default function HomePage() {
  const { id, text } = SELF_ITEMS[0]!;
  return (
    <main className={`home-page ${styles.page}`}>
      <section className="home-hero" data-band="night" aria-labelledby="home-title">
        <HomeHeader />

        <div className="home-hero__grid">
          <Suspense>
            <DeletedNotice />
          </Suspense>
          {/* Бренд — геройский сигнал; запрос про Big Five ведёт на /big-five-test */}
          <h1 id="home-title" className={styles.heroHeading}>
            <span className={styles.brandSignal}>Грани</span>
            <span className="home-title__main">Узнай себя <em>глубже</em></span>
          </h1>
          <CrystalScene />
          <div className="home-hero__copy">
            <p className="home-kicker"><Link href="/big-five-test" className={styles.methodLink}>Тест личности Big Five</Link></p>
            <p className="home-lead">
              <span>Узнай свой тип личности и пять ключевых черт.</span>
              <span>Пойми, что даёт тебе энергию, как ты общаешься и принимаешь решения.</span>
            </p>
            <div className="home-time">
              50 утверждений · ≈ 10 минут · Без регистрации
            </div>
            <div className="home-hero__actions">
              <Link className="button button--lg" href="/test">
                Пройти тест бесплатно <span aria-hidden="true">→</span>
              </Link>
              <Link className={styles.secondaryAction} href="#about">Пример результата</Link>
            </div>
            <TestAccessNote compact />
          </div>
          <ul className={styles.traitTease} aria-label="Пять черт Big Five">
            {HERO_TRAITS.map((trait) => (
              <li key={trait}>{trait}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.discovery} data-band="night" aria-labelledby="discovery-title">
        <div className={styles.discoveryHeader}>
          <h2 id="discovery-title">Что хочешь узнать?</h2>
          <Link href="/tests" className={styles.discoveryAll}>Все тесты <span aria-hidden="true">→</span></Link>
        </div>
        <ul className={styles.discoveryGrid}>
          {DISCOVERY_LINKS.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={styles.discoveryCard}>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <span className={styles.discoveryMeta}>
                  <span>{item.meta}</span>
                  <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <HomeTrialClient item={{ id, text }} continueHref="/test" remaining={SELF_ITEMS.length - 1} />
      <NewYearBanner />

      <section className="home-feature-strip" data-band="night" aria-label="Что даёт тест">
        {FEATURES.map((feature) => (
          <div className="home-feature" key={`${feature.title}-${feature.text}`}>
            <span className="home-feature__icon">
              <HomeIcon name={feature.icon} />
            </span>
            <span>
              <b>{feature.title}</b>
              <small>{feature.text}</small>
            </span>
          </div>
        ))}
      </section>

      <section id="about" className="home-section home-result" aria-labelledby="result-title">
        <div className="home-section__copy">
          <p className="home-kicker">Твой результат</p>
          <h2 id="result-title">Больше, чем просто тип</h2>
          <p>
            Сразу после теста ты бесплатно увидишь свой тип и пять шкал личности. Вход через VK ID нужен только для
            сохранения, карточки для сторис и других дополнительных возможностей. Если захочешь глубже —{" "}
            <Link className={styles.resultOfferLink} href="#home-paid">посмотри, что входит в платный разбор</Link>.
          </p>
          <Link className="button button--lg" href="/test">
            Пройти тест <span aria-hidden="true">→</span>
          </Link>
        </div>

        <article className="home-result-card" data-band="night" aria-label="Пример карточки результата">
          <div className="home-result-card__art">
            <span className="home-example">Пример</span>
            <HomeTypeGem code="+-++" size={220} />
          </div>
          <p>Твой тип</p>
          <h3>Искра</h3>
          <span>Энергия · Вдохновение · Новые идеи</span>
          <InView className="home-result-card__scales">
            {RESULT_TRAITS.map((trait) => (
              <div className="home-scale" key={trait.label}>
                <div>
                  <span>{trait.label}</span>
                  <b><CountUp value={trait.value} suffix="%" /></b>
                </div>
                <i>
                  <span style={{ width: `${trait.value}%` }} />
                </i>
              </div>
            ))}
          </InView>
        </article>

        <div className="home-note-cards">
          {RESULT_NOTES.map((note) => (
            <article className="home-note-card" key={note.title}>
              <span className="home-note-card__icon">
                <HomeIcon name={note.icon} />
              </span>
              <h3>{note.title}</h3>
              <small className={styles.exampleNote}>{note.icon === "eye" ? "Пример бесплатного раздела" : "Пример платного разбора"}</small>
              <p>{note.text}</p>
              {note.icon === "eye" && <small className={styles.exampleNote}>Появится бесплатно после ответов трёх друзей.</small>}
            </article>
          ))}
        </div>
      </section>

      <section id="home-paid" className={styles.paidSection} data-band="night" aria-labelledby="paid-title">
        <header className={styles.paidHeader}>
          <div>
            <p className="home-kicker">Платные разборы и продукты</p>
            <h2 id="paid-title">Что можно узнать глубже</h2>
            <p>Бесплатный результат остаётся доступным. Подробные разборы — отдельный шаг, если хочется лучше понять себя или отношения.</p>
          </div>
          <Link className={styles.paidNav} href="/pricing">Все разборы и цены <span aria-hidden="true">→</span></Link>
        </header>
        <article className={styles.paidFeatured} aria-labelledby="paid-full-title">
          <div className={styles.paidCopy}>
            <p className={styles.paidTag}>После Big Five</p>
            <h3 id="paid-full-title">Полный разбор личности</h3>
            <p>Не только пять шкал, а подробный текст о том, как твои черты сочетаются в жизни.</p>
            <div className={styles.paidPrice}>{formatRub(PRODUCT_PRICES.full)}</div>
            <ul className={styles.paidBenefits}>
              <li>Личный портрет и сильные стороны</li>
              <li>Слепые зоны и рекомендации</li>
              <li>Общение, работа и конфликты</li>
            </ul>
            <div className={styles.paidActions}>
              <Link className="button" href="/pricing#price-full">Состав и примеры <span aria-hidden="true">→</span></Link>
              <Link className={styles.paidNav} href="/test">К своему тесту <span aria-hidden="true">→</span></Link>
            </div>
            <p className={styles.paidFoot}>Покупка доступна после бесплатного результата и входа. Вход сам по себе не списывает деньги.</p>
          </div>
          <figure className={styles.paidExample}>
            <Link href="/pricing#price-full" aria-label="Посмотреть примеры страниц полного разбора">
              <Image src="/pricing/portrait-example-v1.webp" alt="Пример страницы полного разбора — портрет личности" width={1124} height={1328} sizes="(max-width: 760px) 82vw, 340px" />
            </Link>
            <figcaption>Пример страницы разбора</figcaption>
          </figure>
        </article>
        <div className={styles.paidGrid}>
          {PAID_DIRECTIONS.map((product) => (
            <article className={styles.paidCard} key={product.href}>
              <h3>{product.title}</h3>
              <p className={styles.paidCardPrice}>{product.price}</p>
              <p>{product.description}</p>
              <p className={styles.paidCardAccess}>{product.access}</p>
              <Link className={styles.paidNav} href={product.href}>{product.action} <span aria-hidden="true">→</span></Link>
            </article>
          ))}
        </div>
      </section>

      <TrustBlock />

      <section className="home-section home-types" data-band="night" aria-labelledby="types-title">
        <div className="home-section__copy">
          <p className="home-kicker">16 типов личности</p>
          <h2 id="types-title">Разные грани — одинаково ценные</h2>
          <p>Каждый тип уникален. Нет «лучших» или «худших» — есть просто разные способы быть собой.</p>
          <Link className="button" href="/types">
            Все типы <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-type-carousel" aria-label="Примеры типов личности">
          {TYPES.map((type) => (
            <article className={`home-type-card home-type-card--${type.tone}`} key={type.code}>
              <div className="home-type-card__art">
                <HomeTypeGem code={type.code} size={240} />
              </div>
              <h3>{type.title}</h3>
              <p>{type.text}</p>
              <Link href={typePath(type.code)} aria-label={`Смотреть тип ${type.title}`}>
                <span>О типе</span><span aria-hidden="true">→</span>
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section home-pair" data-band="night" aria-labelledby="pair-title">
        <div className="home-section__copy">
          <p className="home-kicker">Совместимость</p>
          <h2 id="pair-title">Как ваши грани сочетаются</h2>
          <p>
            Пройдите тест и позовите партнёра по ссылке. Типы обоих и процент совместимости — бесплатно: видно, в чём вы сходны и в чём дополняете друг друга.
          </p>
          <Link className="button button--lg" href="/compatibility">
            Проверить совместимость <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-pair__cards" aria-label="Пример совместимости">
          <article className="home-person-card home-person-card--leaf">
            <div className={styles.personGem}><HomeTypeGem code="+-++" size={230} /></div>
            <h3>Искра</h3>
          </article>
          <div className="home-pair-score">
            <span className="home-example">Пример</span>
            <span aria-hidden="true">♥</span>
            <strong><CountUp value={78} suffix="%" /></strong>
            <p>Индекс сочетания профилей</p>
            <small>Сочетание профилей, не прогноз отношений.</small>
          </div>
          <article className="home-person-card home-person-card--glass">
            <div className={styles.personGem}><HomeTypeGem code="++--" size={230} /></div>
            <h3>Архитектор</h3>
          </article>
          <div className="home-pair-list">
            <b>Вам легко вместе в:</b>
            <span>общении</span>
            <span>интересе к новому</span>
            <span>поддержке идей</span>
            <b>Стоит договориться о:</b>
            <em>планировании</em>
            <em>темпе жизни</em>
            <em>распределении обязанностей</em>
          </div>
        </div>
      </section>

      <section className={`home-section ${styles.shortTests}`} aria-labelledby="short-tests-title">
        <div className="home-section__copy">
          <p className="home-kicker">Без регистрации</p>
          <h2 id="short-tests-title">Ещё тесты</h2>
          <p>Короткие бесплатные тесты: результат сразу в браузере, вход не нужен. Big Five и остальные — на странице всех тестов.</p>
          <Link className="button" href="/tests">
            Все тесты <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className={styles.shortTestGrid}>
          {SHORT_TEST_CARDS.map((test) => (
            <Link key={test.href} className={styles.shortTestCard} href={test.href} data-band="night">
              <img src={test.image} alt="" width={test.width} height={test.height} loading="lazy" decoding="async" />
              <h3>{test.title}</h3>
              <p>{test.description}</p>
              <span className={styles.shortTestMeta}>
                <span>Без регистрации · {test.duration}</span>
                <span aria-hidden="true">→</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section home-articles" aria-labelledby="articles-title">
        <div className="home-section__copy">
          <p className="home-kicker">Статьи</p>
          <h2 id="articles-title">Понимать себя и других — проще</h2>
          <p>С чего начать: как сравнить характеры в паре, чем отличаются модели личности и почему взгляд друзей не всегда совпадает с самооценкой. Если интересно, <Link className={styles.methodLink} href="/articles/ipip-50">как устроен опросник IPIP-50</Link>, об этом тоже есть материал.</p>
          <Link className="button" href="/articles">
            Все статьи <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-article-grid">
          {homeArticles().map((card) => (
            <article className="home-article-card" data-band="night" key={card.slug}>
              <div className="home-article-card__image">
                <img src={card.image} alt={card.imageAlt} width={630} height={698} loading="lazy" decoding="async" />
                <span>{card.tag}</span>
              </div>
              <h3>{card.heading}</h3>
              <p>{firstSentences(card.description, 120)}</p>
              <small>{articleDate(card.date)}</small>
              <Link href={`/articles/${card.slug}`} aria-label={`Открыть статью ${card.title}`}>
                <span>Читать статью</span><span aria-hidden="true">→</span>
              </Link>
            </article>
          ))}
        </div>
      </section>
      <JsonLd data={siteJsonLd(HOME_DESCRIPTION)} />
    </main>
  );
}
