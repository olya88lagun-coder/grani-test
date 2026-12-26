import { shortTestTypeBySlug } from "@grani/content/short-tests";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { GoalOnView } from "@/components/GoalOnView";
import { JsonLd } from "@/components/JsonLd";
import { faqJsonLd, publicMetadata, webPageJsonLd } from "@/lib/seo";
import { AttachmentHeroAction } from "./AttachmentHeroAction";
import { requireShortTest } from "./ShortTestPage";
import styles from "./short-test-page.module.css";

export function shortTestTypeParams(slug: string): { type: string }[] {
  return requireShortTest(slug).types.map((type) => ({ type: type.slug }));
}

export function shortTestTypeMetadata(slug: string, typeSlug: string): Metadata {
  const test = requireShortTest(slug);
  const type = shortTestTypeBySlug(test, typeSlug);
  if (!type) return {};
  return publicMetadata({ title: type.page.title, description: type.page.description, path: `${test.path}/${type.slug}` });
}

const TEMPERAMENT_DETAILS: Record<string, { ext: string; emotion: string; faq: { question: string; answer: string }[] }> = {
  sanguine: {
    ext: "Выше", emotion: "Ниже",
    faq: [
      { question: "Как отличить сангвиника от холерика?", answer: "Оба типа обычно тяготеют к общению и активности. В этой модели сангвиник отличается более низкой эмоциональной реактивностью, а холерик — более высокой." },
      { question: "Может ли сангвиник любить одиночество?", answer: "Да. Экстраверсия — шкала предпочтений, а не требование постоянно общаться. Любому человеку нужно время на отдых." },
    ],
  },
  choleric: {
    ext: "Выше", emotion: "Выше",
    faq: [
      { question: "Всегда ли холерик агрессивен?", answer: "Нет. Быстрые и яркие реакции не означают агрессию. На поведение влияют навыки саморегуляции, обстоятельства и личные ценности." },
      { question: "Чем холерик отличается от сангвиника?", answer: "В этой модели оба типа характеризуются повышенной экстраверсией, но у холерика выше эмоциональная реактивность." },
    ],
  },
  phlegmatic: {
    ext: "Ниже", emotion: "Ниже",
    faq: [
      { question: "Флегматик — это ленивый человек?", answer: "Нет. Спокойный темп и более низкая эмоциональная реактивность не говорят о мотивации, способностях или трудолюбии." },
      { question: "Чем флегматик отличается от меланхолика?", answer: "В этой модели оба чаще предпочитают спокойную обстановку, но флегматик обычно менее эмоционально реактивен." },
    ],
  },
  melancholic: {
    ext: "Ниже", emotion: "Выше",
    faq: [
      { question: "Меланхолик — это депрессия?", answer: "Нет. Темперамент описывает особенности реакций, а депрессия — отдельное клиническое состояние. Название типа не является диагнозом." },
      { question: "Может ли меланхолик быть общительным?", answer: "Да. Более низкая экстраверсия не исключает общительность, близкие отношения или публичную работу. Важны конкретная ситуация и индивидуальные предпочтения." },
    ],
  },
};
const TYPE_SECTIONS = ["features", "strengths", "challenges", "work", "relationships", "stress", "communication"];
const TYPE_LABELS = ["Особенности", "Сильные стороны", "Сложности", "Работа", "Отношения", "Стресс", "Общение"];

// Страница одного типа короткого теста: текст для поиска и ссылка на сам тест
export function ShortTestTypePage({ slug, typeSlug, palette }: { slug: string; typeSlug: string; palette?: string }) {
  const test = requireShortTest(slug);
  const type = shortTestTypeBySlug(test, typeSlug);
  if (!type) notFound();
  const path = `${test.path}/${type.slug}`;
  const others = test.types.filter((other) => other.key !== type.key);
  const temperament = slug === "temperament" ? TEMPERAMENT_DETAILS[type.key] : undefined;
  return (
    <main className={`inner-page ${styles.page}${temperament ? ` ${styles.temperamentProfile}` : ""}`} data-palette={palette}>
      <JsonLd data={webPageJsonLd({ title: type.page.title, description: type.page.description, path })} />
      {temperament && <JsonLd data={faqJsonLd(temperament.faq)} />}
      {temperament && <GoalOnView key={type.slug} goal="temperament_guide_view" />}
      <div className={styles.container}>
        <Breadcrumbs items={[{ name: test.h1, path: test.path }, { name: type.name, path }]} />
        <header className={temperament ? `${styles.header} ${styles.typeHero}` : styles.header}>
          <div className={temperament ? styles.typeHeroCopy : styles.typeStandardCopy}>
          {temperament && <p className={styles.typeEyebrow}>Тип темперамента</p>}
          <h1 className={styles.title}>{type.name}</h1>
          <p className={styles.lead}>{type.tagline}</p>
          {temperament ? (
            <>
              <AttachmentHeroAction className="button" anchor="temperament-test" slug="temperament" path={test.path} />
              <p className={styles.facts}>24 утверждения · около 4 минут · без регистрации</p>
            </>
          ) : slug === "attachment" ? (
            <>
              <div className={styles.attachmentTypeActions}>
                <Link className="button" href={`${test.path}#attachment-test`}>Пройти бесплатный тест <span aria-hidden="true">→</span></Link>
                <Link href={`${test.path}/sochetaniya`}>Сочетания типов в паре</Link>
              </div>
              <p className={styles.facts}>30 утверждений · около 5 минут · без регистрации</p>
            </>
          ) : (
            <p>
              <Link className="button" href={test.path}>
                Пройти {test.h1.toLowerCase()} <span aria-hidden="true">→</span>
              </Link>
            </p>
          )}
          </div>
          {temperament && (
            <figure className={styles.typeFigure}>
              <figcaption>Место на карте темпераментов</figcaption>
              <p className={styles.typeAxis}>Эмоциональность: выше ↑</p>
              <div className={styles.typeMatrix} role="img" aria-label={`${type.name}: экстраверсия ${temperament.ext.toLowerCase()}, эмоциональность ${temperament.emotion.toLowerCase()}`}>
                {["melancholic", "choleric", "phlegmatic", "sanguine"].map((key) => (
                  <span key={key} data-active={key === type.key}>{test.types.find((item) => item.key === key)?.name}</span>
                ))}
              </div>
              <p className={styles.typeAxisX}>Экстраверсия: выше →</p>
              <p className={styles.typeAxisNote}>Область типа, а не индивидуальные баллы.</p>
            </figure>
          )}
        </header>
        {temperament && (
          <nav className={styles.typeContents} aria-label="На этой странице">
            {TYPE_SECTIONS.map((id, i) => <a key={id} href={`#${id}`}>{TYPE_LABELS[i]}</a>)}
            <a href="#type-faq">Вопросы и ответы</a>
            <a href="#other-types">Другие типы</a>
          </nav>
        )}
        <article className={styles.reading}>
          {type.page.sections.map((section, i) => (
            <section key={section.heading} id={temperament ? TYPE_SECTIONS[i] : undefined}>
              <h2>{section.heading}</h2>
              <p>{section.text}</p>
            </section>
          ))}
          <p className={styles.disclaimer}>{test.disclaimer}</p>
          {temperament && (
            <section id="type-faq">
              <h2>Вопросы и ответы</h2>
              {temperament.faq.map((item) => (
                <details key={item.question} className={styles.faq}>
                  <summary>{item.question}</summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </section>
          )}
          <section id={temperament ? "other-types" : undefined}>
            <h2>Другие типы</h2>
            <ul className={styles.types}>
              {others.map((other) => (
                <li key={other.key}>
                  {temperament ? (
                    <Link className={styles.temperamentTypeLink} href={`${test.path}/${other.slug}`} data-type={other.key}>
                      <span className={styles.typeMiniMap} aria-hidden="true"><i /></span>
                      <span><strong>{other.name}</strong><small>{other.tagline}</small></span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  ) : (
                    <><Link href={`${test.path}/${other.slug}`}>{other.name}</Link><span>{other.tagline}</span></>
                  )}
                </li>
              ))}
            </ul>
          </section>
          {temperament && (
            <section className={styles.typeFinish}>
              <h2>Узнайте свой темперамент</h2>
              <p>Сравните свои ответы по двум шкалам — результат может оказаться смешанным.</p>
              <AttachmentHeroAction className="button" anchor="temperament-test" slug="temperament" path={test.path} />
              <div className={styles.typeRelated}>
                <Link href="/big-five-test">Big Five — пять черт личности →</Link>
                <Link href="/privyazannost">Тест на тип привязанности →</Link>
              </div>
            </section>
          )}
        </article>
      </div>
    </main>
  );
}
