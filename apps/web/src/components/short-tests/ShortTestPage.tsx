import { getShortTest, type ShortTestDefinition } from "@grani/content/short-tests";
import type { Metadata } from "next";
import Link from "next/link";
import { GoalOnView } from "@/components/GoalOnView";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { faqJsonLd, publicMetadata, webPageJsonLd } from "@/lib/seo";
import { AttachmentHeroAction } from "./AttachmentHeroAction";
import { ShortTestRunner } from "./ShortTestRunner";
import styles from "./short-test-page.module.css";

export type RelatedLink = { href: string; label: string; text: string };
type HeroImage = { desktop: string; mobile: string; width: number; height: number };

type ShortTestPageProps = {
  slug: string;
  lead: string;
  facts: string;
  related: readonly RelatedLink[];
  palette?: string;
  heroImage?: HeroImage;
  showContents?: boolean;
  attachmentPreview?: boolean;
};

const ATTACHMENT_CONTENT_LINKS = [
  { id: "brief", label: "Кратко о привязанности" },
  { id: "guide", label: "Что показывает тест" },
  { id: "types", label: "Четыре типа и сочетания" },
  { id: "faq", label: "Вопросы и ответы" },
  { id: "sources", label: "Источники" },
] as const;

const CONTENT_LINKS = [
  { id: "brief", label: "Кратко о темпераменте" },
  { id: "guide", label: "Как устроен тест" },
  { id: "types", label: "Четыре темперамента" },
  { id: "faq", label: "Вопросы и ответы" },
  { id: "sources", label: "Источники" },
] as const;

export function requireShortTest(slug: string): ShortTestDefinition {
  const test = getShortTest(slug);
  if (!test) throw new Error(`Unknown short test ${slug}`);
  return test;
}

export function shortTestPageMetadata(slug: string): Metadata {
  const test = requireShortTest(slug);
  return publicMetadata({ title: test.title, description: test.description, path: test.path });
}

// Страница короткого теста. Первый экран и раскладка — по дизайну Codex для /privyazannost (PR #180),
// вынесены сюда, чтобы все короткие тесты выглядели одинаково
export function ShortTestPage({ slug, lead, facts, related, palette, heroImage, showContents, attachmentPreview }: ShortTestPageProps) {
  const test = requireShortTest(slug);
  const anchor = `${test.slug}-test`;
  const temperamentPreview = slug === "temperament";
  const enhancedHero = attachmentPreview || temperamentPreview;
  const contentLinks = attachmentPreview ? ATTACHMENT_CONTENT_LINKS : CONTENT_LINKS;
  return (
    <main className={`${styles.landing}${showContents ? ` ${styles.editorial}` : ""}${enhancedHero ? ` ${styles.attachmentLanding}` : ""}${temperamentPreview ? ` ${styles.temperamentLanding}` : ""}`} data-palette={palette ?? "default"} data-night-entry>
      {slug === "attachment" && <GoalOnView goal="attachment_landing_view" />}
      {temperamentPreview && <GoalOnView goal="temperament_landing_view" />}
      <JsonLd data={webPageJsonLd({ title: test.title, description: test.description, path: test.path })} />
      <JsonLd data={faqJsonLd(test.faq)} />
      <header className={`${styles.hero}${heroImage ? ` ${styles.heroWithImage}` : ""}${enhancedHero ? ` ${styles.attachmentHero}` : ""}`} data-band="night">
        <div className={styles.heroWrap}>
          <Breadcrumbs items={[{ name: "Тесты", path: "/tests" }, { name: test.h1, path: test.path }]} />
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <h1 className={styles.title}>{test.h1}</h1>
              <p className={styles.heroLead}>{lead}</p>
              {enhancedHero ? (
                <>
                  <ul className={styles.attachmentFacts} aria-label="О тесте">
                    <li><strong>{temperamentPreview ? 24 : 30}</strong><span>{temperamentPreview ? "утверждения" : "утверждений"}</span></li>
                    <li><strong>{temperamentPreview ? "4 мин" : "5 мин"}</strong><span>примерно</span></li>
                    <li><strong>0 ₽</strong><span>результат</span></li>
                  </ul>
                  <AttachmentHeroAction className={`button ${styles.heroAction}`} anchor={anchor} slug={temperamentPreview ? "temperament" : "attachment"} />
                  <p className={styles.facts}>Без регистрации · Результат сразу</p>
                </>
              ) : (
                <>
                  <a className={`button ${styles.heroAction}`} href={`#${anchor}`}>
                    Пройти тест <span aria-hidden="true">→</span>
                  </a>
                  <p className={styles.facts}>{facts}</p>
                </>
              )}
            </div>
            {attachmentPreview && (
              <figure className={styles.attachmentPreview} data-testid="attachment-hero-preview">
                <figcaption>
                  <strong>Карта привязанности</strong>
                  <span>Пример результата, не ваши данные</span>
                </figcaption>
                <p className={styles.previewAxis}>Тревожность ↑</p>
                <div className={styles.previewMap} role="img" aria-label="Пример: тревожность 30 процентов, избегание 30 процентов. Четыре области: тревожный, тревожно-избегающий, надёжный и избегающий типы.">
                  <span>Тревожный</span><span>Тревожно-избегающий</span>
                  <span>Надёжный</span><span>Избегающий</span>
                  <i aria-hidden="true" />
                </div>
                <p className={styles.previewAxisX}>Избегание →</p>
                <div className={styles.previewScores}><span>Тревожность <b>30%</b></span><span>Избегание <b>30%</b></span></div>
              </figure>
            )}
            {temperamentPreview && (
              <figure className={styles.attachmentPreview} data-testid="temperament-hero-preview">
                <figcaption><strong>Карта темперамента</strong><span>Пример результата, не ваши данные</span></figcaption>
                <p className={styles.previewAxis}>Эмоциональность ↑</p>
                <div className={`${styles.previewMap} ${styles.temperamentMap}`} role="img" aria-label="Пример: экстраверсия 70 процентов, эмоциональность 30 процентов. Четыре области: меланхолик, холерик, флегматик и сангвиник.">
                  <span>Меланхолик</span><span>Холерик</span><span>Флегматик</span><span>Сангвиник</span>
                  <i aria-hidden="true" />
                </div>
                <p className={styles.previewAxisX}>Экстраверсия →</p>
                <div className={styles.previewScores}><span>Эмоциональность <b>30%</b></span><span>Экстраверсия <b>70%</b></span></div>
              </figure>
            )}
            {heroImage ? (
              <picture className={styles.heroPicture} aria-hidden="true">
                <source media="(max-width: 680px)" srcSet={heroImage.mobile} />
                <img src={heroImage.desktop} alt="" width={heroImage.width} height={heroImage.height} fetchPriority="high" />
              </picture>
            ) : (
              <div className={styles.heroArt} aria-hidden="true">
                <img src="/home/hero-gem.webp" alt="" width={900} height={900} fetchPriority="high" />
              </div>
            )}
          </div>
        </div>
      </header>

      <div className={styles.container}>
        <div className={styles.test} id={anchor} tabIndex={-1}>
          <ShortTestRunner slug={test.slug} />
        </div>
        {showContents && (
          <nav className={styles.contents} aria-label="На этой странице">
            <p>На этой странице</p>
            <ul>
              {contentLinks.map(({ id, label }) => (
                <li key={id}><a href={`#${slug}-${id}`}>{label}</a></li>
              ))}
            </ul>
          </nav>
        )}
        <article className={styles.reading}>
          <section className={styles.brief} id={showContents ? `${slug}-brief` : undefined}>
            <h2>{attachmentPreview ? "Как узнать свой тип привязанности" : temperamentPreview ? "Как узнать свой темперамент" : "Кратко"}</h2>
            <p>{test.brief}</p>
          </section>

          {test.sections.map((section, index) => (
            <section key={section.heading} id={showContents && index === 0 ? `${slug}-guide` : undefined}>
              <h2>{section.heading}</h2>
              <p>{section.text}</p>
            </section>
          ))}

          <section id={showContents ? `${slug}-types` : undefined}>
            <h2>Все типы подробно</h2>
            <ul className={`${styles.types}${temperamentPreview ? ` ${styles.temperamentTypes}` : ""}`}>
              {test.types.map((type) => (
                <li key={type.key} data-type={temperamentPreview ? type.key : undefined}>
                  {temperamentPreview ? (
                    <Link className={styles.temperamentTypeLink} href={`${test.path}/${type.slug}`}>
                      <span className={styles.typeMiniMap} aria-hidden="true"><i /></span>
                      <span><strong>{type.name}</strong><small>{type.tagline}</small></span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  ) : (
                    <><Link href={`${test.path}/${type.slug}`}>{type.name}</Link><span>{type.tagline}</span></>
                  )}
                </li>
              ))}
            </ul>
            {test.pairOffer && (
              <p>
                <Link href={`${test.path}/sochetaniya`}>Сочетания типов в паре: все десять</Link>
              </p>
            )}
          </section>

          <section id={showContents ? `${slug}-faq` : undefined}>
            <h2>Вопросы и ответы</h2>
            {test.faq.map((item) => (
              <details key={item.question} className={styles.faq}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </section>

          <section id={showContents ? `${slug}-sources` : undefined}>
            <h2>Источники</h2>
            <ol className={styles.sources}>
              {test.sources.map((source) => (
                <li key={source}>{source}</li>
              ))}
            </ol>
          </section>

          <p className={styles.disclaimer}>{test.disclaimer}</p>

          {enhancedHero && (
            <section className={styles.attachmentReturn}>
              <h2>Хотите узнать свой тип?</h2>
              <p>Пройдите {temperamentPreview ? "24 утверждения" : "30 утверждений"} и получите карту двух шкал бесплатно.</p>
              <AttachmentHeroAction className="button" anchor={anchor} slug={temperamentPreview ? "temperament" : "attachment"} />
            </section>
          )}
          <section className={styles.next}>
            <h2>Что ещё пройти</h2>
            <ul className={styles.types}>
              {related.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                  <span>{link.text}</span>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </div>
    </main>
  );
}
