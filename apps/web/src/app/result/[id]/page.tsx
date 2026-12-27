import { getLibrary } from "@grani/content/data";
import { formatRub, PRODUCT_PRICES, unlockedKinds } from "@grani/core";
import { getResultForOwner, listOwnedProducts } from "@grani/db";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GoalLink } from "@/components/GoalLink";
import { GoalOnView } from "@/components/GoalOnView";
import { GemPortrait } from "@/components/GemPortrait";
import { gemAssetDir } from "@/lib/gem-assets";
import styles from "./result-night.module.css";
import { ScaleMeter } from "@/components/ScaleMeter";
import { MyFacets } from "./MyFacets";
import { REPORT_DISCLAIMER } from "@/lib/report-view";
import { buildResultView } from "@/lib/result-view";
import { TYPE_VISUALS } from "@/lib/type-visuals";
import { getDb } from "@/server/db";
import { requireUser } from "@/server/viewer";
import { FriendsBlock } from "./FriendsBlock";
import { NotificationsBlock } from "./NotificationsBlock";
import { PairsBlock } from "./PairsBlock";
import { ReportOffer } from "./ReportOffer";
import { ResultReveal } from "./ResultReveal";
import { ScaleDetails } from "./ScaleDetails";
import { ShareCard } from "./ShareCard";
import { StickyReportCta } from "./StickyReportCta";

export const metadata: Metadata = { title: "Мой результат" };

// Главные действия первого экрана ведут к разделам ниже; якоря — id их заголовков
const SECONDARY_ACTIONS = [
  { href: "#share", label: "Карточка для сторис" },
  { href: "#pairs", label: "Позвать партнёра" },
  { href: "#friends", label: "Позвать друзей" },
] as const;

// Длинные названия («Вдохновительница», «Тихая хранительница») не должны заходить на карточку шкал:
// размер заголовка зависит от самого длинного слова, переносится название только по пробелам
function nameSizeClass(name: string): string {
  const longestWord = Math.max(...name.split(/\s+/).map((word) => word.length));
  if (longestWord > 13) return "result-hero__name--l";
  if (longestWord > 10) return "result-hero__name--m";
  return "";
}

export default async function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const result = await getResultForOwner(getDb(), id, user.id);
  if (!result) notFound();
  const view = buildResultView(getLibrary(), result, user.gender);
  const visual = TYPE_VISUALS[view.dir];
  if (!visual) notFound();
  const reportOpen = unlockedKinds(await listOwnedProducts(getDb(), { resultId: result.id })).has("full");

  return (
    <main className={`inner-page inner-page--result ${styles.page}`} data-night-entry data-band="night">
      <GoalOnView goal="result_view" />
      <ResultReveal key={result.id} dir={gemAssetDir(view.dir)} name={view.name} />
      <div className="page page--result stack">
        <section data-band="night" className="result-hero" aria-labelledby="result-name">
          <div className="result-hero__copy">
            <p className="eyebrow">Твой результат</p>
            <h1 id="result-name" tabIndex={-1} className={`display ${nameSizeClass(view.name)}`}>
              {view.name}
            </h1>
            {view.profileNotice && <p className={styles.profileNotice}>{view.profileNotice}</p>}
            <p className="lead">{view.shortText}</p>
            <ul className="result-tags" aria-label="Черты типа">
              <li className="result-tags__accent">{view.stabilityTag}</li>
              {view.keywords.map((word) => (
                <li key={word}>{word}</li>
              ))}
            </ul>
          </div>

          <aside className="result-card" aria-labelledby="scales">
            <div className={styles.scaleOverviewHead}>
              <GemPortrait dir={gemAssetDir(view.dir)} size={112} priority />
              <div><p className="eyebrow">Бесплатный профиль</p><h2 id="scales" className="result-card__title">Пять шкал личности</h2></div>
            </div>
            <div className="result-card__scales">
              {view.scales.map(scale => <ScaleMeter key={scale.trait} scale={scale} />)}
            </div>
            <p className={styles.scaleHint}>Шкала от 0 до 100, не процентили. <a href="#scale-texts">Что значат мои шкалы →</a></p>
          </aside>

          <p className={`result-temperament ${styles.temperament}`}>
              {view.temperament ? <span>Ориентир по темпераменту: <Link href={view.temperament.path}>{view.temperament.name}</Link></span> : <span>По Big Five темперамент однозначно не определяется.</span>}
              <Link href="/temperament">Пройти тест на темперамент <span aria-hidden="true">→</span></Link>
            </p>

          <div className="result-hero__actions">
              {reportOpen ? (
                <Link className="button" href={`/report/${result.id}`}>
                  Читать полный разбор <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <GoalLink className="button" href="#report" goal="report_click">
                  Получить полный разбор — {formatRub(PRODUCT_PRICES.full)} <span aria-hidden="true">→</span>
                </GoalLink>
              )}
              {SECONDARY_ACTIONS.map((action) => (
                <a key={action.href} className="button button--ghost" href={action.href}>
                  {action.label}
                </a>
              ))}
          </div>
        </section>

        {reportOpen && <ReportOffer result={result} />}

        <section className="result-scales" aria-labelledby="scale-texts">
          <p className="eyebrow">Из чего складывается тип</p>
          <h2 id="scale-texts">Что значат твои шкалы</h2>
          <p className="result-scales__intro">{view.stabilityText}</p>
          <p className="muted">Баллы от 0 до 100 отражают твои ответы, а не место среди других людей. Нет «хорошего» или «плохого» полюса.</p>
          <div className="result-scales__grid">
            {view.scales.map((scale, index) => (
              <ScaleDetails key={scale.trait} scale={scale} open={index === 0} />
            ))}
          </div>
        </section>

        <section className={styles.facetsPanel} aria-labelledby="result-facets-title">
          <div><h2 id="result-facets-title">Твой интерактивный кристалл</h2><p>Выбери грань, чтобы увидеть свой балл по шкале.</p></div>
          <MyFacets dir={gemAssetDir(view.dir)} scales={view.scales.map(({ trait, label, score }) => ({ trait, label, score }))}>
            <GemPortrait dir={gemAssetDir(view.dir)} size={200} />
          </MyFacets>
        </section>

        {!reportOpen && <ReportOffer result={result} />}

        <ShareCard
          cardUrl={`/cards/${view.dir}${user.gender === "female" ? "?f=1" : ""}`}
          fileName={`grani-${view.dir}.png`}
          typeName={view.name}
        />

        <FriendsBlock resultId={result.id} dir={gemAssetDir(view.dir)} />

        <PairsBlock userId={user.id} resultId={result.id} dir={gemAssetDir(view.dir)} />

        <NotificationsBlock userId={user.id} />

        <div className="row">
          <Link className="button button--ghost" href="/test">
            Пройти заново
          </Link>
          <form action="/api/auth/logout" method="post">
            <button type="submit" className="button button--ghost">
              Выйти
            </button>
          </form>
        </div>
        <p className="muted">{REPORT_DISCLAIMER}</p>
        <p>
          <Link className="muted" href="/me/delete">
            Удалить мои данные
          </Link>
        </p>
      </div>
      {!reportOpen && <StickyReportCta label={`Открыть полный разбор — ${formatRub(PRODUCT_PRICES.full)}`} />}
    </main>
  );
}
