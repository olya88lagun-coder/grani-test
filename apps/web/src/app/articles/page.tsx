import { getArticles } from "@grani/content/data";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { NightClosing, NightHero } from "@/components/NightHero";
import { TestCta } from "@/components/TestCta";
import { articleCard } from "@/lib/article-visuals";
import { articleDate, publicMetadata } from "@/lib/seo";
import { ArticleGrid } from "./ArticleGrid";
import { ArticleCover } from "@/components/ArticleCover";

export const metadata = publicMetadata({
  title: "Статьи о личности и отношениях",
  description: "Статьи о модели «Большая пятёрка»: как устроены черты характера, чем интроверт отличается от застенчивого, как нас видят друзья и что важно для совместимости пары.",
  path: "/articles",
});

// Верх журнала — самая свежая статья; остальные идут сеткой от новых к старым с фильтром по рубрикам
export default function ArticlesPage() {
  const cards = getArticles().map(articleCard);
  const featured = cards[0];
  const rest = cards.slice(1);
  const dates = Object.fromEntries(cards.map((card) => [card.slug, articleDate(card.date)]));

  return (
    <main className="inner-page inner-page--articles" data-night-entry>
      <NightHero title="Статьи" eyebrow="Журнал «Граней»" breadcrumbs={<Breadcrumbs items={[{ name: "Статьи", path: "/articles" }]} />}>
        <p>О личности, отношениях и том, как нас видят другие. Психология — просто, глубоко и по делу.</p>
        <p><Link href="/tests">Все бесплатные тесты личности</Link> · <Link href="/compatibility">Тест на совместимость для двоих</Link></p>
      </NightHero>
      <div className="page page--wide stack">
        {featured && (
          <Link className="journal-featured" data-band="night" href={`/articles/${featured.slug}`}>
            <div className="journal-featured__body">
              <span className="article-badge">{featured.tag}</span>
              <h2>{featured.title}</h2>
              <p>{featured.description}</p>
              <p className="article-tile__meta">
                {dates[featured.slug]} <span aria-hidden="true">→</span>
              </p>
            </div>
            <ArticleCover article={featured} className="journal-featured__image" sizes="(max-width: 899px) 100vw, 55vw" preload />
          </Link>
        )}

        <section className="journal-list stack" aria-labelledby="all-articles">
          <h2 id="all-articles">Все статьи</h2>
          <ArticleGrid articles={rest} dates={dates} />
        </section>
      </div>
      <NightClosing><TestCta /></NightClosing>
    </main>
  );
}
