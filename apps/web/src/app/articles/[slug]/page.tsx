import { TRAITS } from "@grani/core";
import { ARTICLE_SOURCES, TRAIT_LABELS } from "@grani/content";
import { getArticles } from "@grani/content/data";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCover } from "@/components/ArticleCover";
import { ArticleTile } from "@/components/ArticleTile";
import { ArticleReading } from "@/components/ArticleReading";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { SourceList } from "@/components/SourceList";
import { TestCta } from "@/components/TestCta";
import { ARTICLE_TEST_CTA, articleTestIntent, type ArticleTestIntent } from "@/lib/article-layout";
import { articleCard } from "@/lib/article-visuals";
import { articleDate, articleJsonLd, faqJsonLd, publicMetadata, traitPath } from "@/lib/seo";

const RELATED_ARTICLES = 3;

export const dynamicParams = false;

export function generateStaticParams() {
  return getArticles().map((article) => ({ slug: article.slug }));
}

type Props = { params: Promise<{ slug: string }> };

const findArticle = (slug: string) => getArticles().find((article) => article.slug === slug) ?? null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = findArticle((await params).slug);
  if (!article) return {};
  const card = articleCard(article);
  const meta = publicMetadata({
    title: article.seoTitle ?? article.title,
    description: article.description,
    path: article.canonical,
    image: { url: card.image, width: 1600, height: 900, alt: card.imageAlt },
  });
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: article.date } };
}

// Автор всех статей — редакция проекта: вымышленных экспертов не заводим
const AUTHOR = "Команда «Граней»";

// Пять черт модели со ссылками на страницы обоих полюсов — общая опора для всех статей.
function FiveTraits() {
  return (
    <section className="five-traits" aria-labelledby="five-traits">
      <div className="five-traits__head">
        <h2 id="five-traits">Пять черт</h2>
        <p>Пять шкал «Большой пятёрки» — у каждой два полюса.</p>
      </div>
      <ul>
        {TRAITS.map((trait) => (
          <li key={trait}>
            <span className="five-traits__name">{TRAIT_LABELS[trait]}</span>
            <span className="five-traits__links">
              <Link href={traitPath(trait, "high")}>высокая</Link>
              <span aria-hidden="true">·</span>
              <Link href={traitPath(trait, "low")}>низкая</Link>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Переводим читателя из материала в соответствующий индексируемый лендинг,
// а не в анкету другого теста. Обычные статьи сохраняют основной CTA Big Five.
function ArticleTest({ intent }: { intent: ArticleTestIntent }) {
  const cta = ARTICLE_TEST_CTA[intent];
  if (intent === "temperament") {
    return (
      <section className="card stack test-cta">
        <h2>Какой у тебя темперамент?</h2>
        <p>{cta.note}</p>
        <div className="row">
          <Link className="button" href={cta.href}>{cta.label} <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    );
  }
  if (intent === "friends") {
    return (
      <section className="card stack test-cta">
        <h2>{cta.heading}</h2>
        <p>{cta.note}</p>
        <div className="row"><Link className="button" href={cta.href}>{cta.label} <span aria-hidden="true">→</span></Link></div>
      </section>
    );
  }
  if (intent === "pair") {
    return (
      <section className="card stack test-cta">
        <h2>Как сочетаются ваши характеры?</h2>
        <p>{cta.note} Бесплатно доступны пять шкал обоих, типы и индекс сочетания. Подробный разбор — по желанию.</p>
        <div className="row">
          <Link className="button" href={cta.href}>{cta.label} <span aria-hidden="true">→</span></Link>
        </div>
        <p><Link href="/together">Грани. Вдвоём — вопросы для разговора</Link></p>
      </section>
    );
  }
  return (
    <>
      <TestCta title="Узнай больше о себе" />
      <p><Link href="/big-five-test">Как устроен тест Big Five (Большая пятёрка)</Link> · <Link href="/tests">Все тесты</Link></p>
    </>
  );
}

export default async function ArticlePage({ params }: Props) {
  const article = findArticle((await params).slug);
  if (!article) notFound();
  const path = article.canonical;
  const intent = articleTestIntent(article.slug, article.tag);
  const card = articleCard(article);
  const sources = ARTICLE_SOURCES[article.slug] ?? [];
  // Три статьи: сначала из той же рубрики, затем самые свежие; остальные доступны через «Все статьи»
  const rest = getArticles().filter((other) => other.slug !== article.slug);
  const others = [...rest.filter((other) => other.tag === article.tag), ...rest.filter((other) => other.tag !== article.tag)]
    .slice(0, RELATED_ARTICLES)
    .map(articleCard);

  return (
    <main className="inner-page inner-page--article">
      <article className="page page--article stack">
        <Breadcrumbs items={[{ name: "Статьи", path: "/articles" }, { name: article.title, path }]} />
        <header className="article-hero">
          <p className="article-hero__meta">
            <span className="article-badge">{card.tag}</span>
            <span>{articleDate(article.date)}</span>
          </p>
          <h1 className="display display--article">{article.title}</h1>
          <p className="article-hero__byline">
            {AUTHOR} · обновлено {articleDate(article.date)} · <Link href="/about">подробнее о методике</Link>
          </p>
        </header>
        <ArticleCover article={card} className="article-hero__image" sizes="(max-width: 980px) 100vw, 980px" preload />
        <blockquote className="article-insight">
          <p>{article.description}</p>
        </blockquote>
        {intent === "pair" && (
          <p className="article-pair-entry"><Link href="/compatibility">Проверить совместимость по характеру →</Link> <span>Бесплатный результат, оба отвечают за себя.</span></p>
        )}
        {intent === "friends" && (
          <p className="article-pair-entry"><Link href="/friends">Тест «Как меня видят друзья» →</Link> <span>Друзьям не нужно регистрироваться; сравнение бесплатно.</span></p>
        )}
        <ArticleReading body={article.body} intent={intent} />
        {article.faq.length > 0 && (
          <section className="stack" aria-labelledby="article-faq">
            <h2 id="article-faq">Вопросы по теме</h2>
            {article.faq.map((item) => (
              <article className="card stack" key={item.question}>
                <h3>{item.question}</h3>
                <p>{item.answer}</p>
              </article>
            ))}
            <JsonLd data={faqJsonLd(article.faq)} />
          </section>
        )}
        <SourceList sources={sources} />
        <FiveTraits />
        <ArticleTest intent={intent} />
        <section className="stack" aria-labelledby="more">
          <h2 id="more">Другие статьи</h2>
          <ul className="article-grid article-grid--more">
            {others.map((other) => (
              <li key={other.slug}>
                <ArticleTile article={other} date={articleDate(other.date)} level={3} />
              </li>
            ))}
          </ul>
          <p><Link href="/articles">Все статьи →</Link></p>
        </section>
        <JsonLd data={articleJsonLd({ title: article.title, description: article.description, path, datePublished: article.date, sources, image: card.image })} />
      </article>
    </main>
  );
}
