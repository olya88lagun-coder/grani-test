import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { publicMetadata, webPageJsonLd } from "@/lib/seo";
import styles from "./tests.module.css";

const PATH = "/tests";
const TITLE = "Каталог тестов — Big Five, темперамент, привязанность и совместимость";
const DESCRIPTION =
  "Выберите бесплатный тест: Big Five, темперамент, тип привязанности или совместимость для двоих. Личный результат сразу, для общей карты пары нужен VK ID.";

export const metadata = publicMetadata({ title: TITLE, description: DESCRIPTION, path: PATH });

const TESTS = [
  {
    // Discovery → индексируемый лендинг; анкета /test закрыта в robots и открывается с лендинга
    href: "/big-five-test",
    aboutHref: "/test",
    aboutLabel: "Сразу к анкете",
    eyebrow: "Главный тест",
    title: "Big Five — Большая пятёрка",
    benefit: "Тип личности и пять черт характера: как ты устроен в целом.",
    meta: "50 утверждений · ≈ 10 минут · бесплатно",
    access: "Результат видно сразу. VK ID — чтобы сохранить, поделиться карточкой или купить разбор.",
    cta: "О тесте и пройти",
    featured: true,
  },
  {
    href: "/compatibility",
    aboutHref: "/articles/test-sovmestimosti-dlya-dvoikh",
    aboutLabel: "Как устроен тест для двоих",
    eyebrow: "Для пары",
    title: "Тест на совместимость для двоих",
    benefit: "Сравните пять черт характера, чтобы узнать, где вы похожи и о чём стоит договориться.",
    meta: "50 утверждений · ≈ 10 минут каждому · бесплатно",
    access: "Отвечаете оба. Для общей карты и приглашения понадобится VK ID у каждого.",
    cta: "Проверить совместимость",
    featured: false,
  },
  {
    href: "/friends",
    aboutHref: "/articles/kak-menya-vidyat",
    aboutLabel: "Что спросить у друзей",
    eyebrow: "Взгляд со стороны",
    title: "Как меня видят друзья",
    benefit: "Сравни самооценку с тем, как твои пять черт проявляются в глазах друзей.",
    meta: "20 вопросов друзьям · ≈ 3 минуты каждому · бесплатно",
    access: "Для личной ссылки нужен сохранённый Big Five и VK ID. Друзья отвечают без входа; сравнение после трёх ответов.",
    cta: "Узнать, как меня видят",
    featured: false,
  },
  {
    href: "/temperament",
    aboutHref: null,
    aboutLabel: null,
    eyebrow: "Без регистрации",
    title: "Тест на темперамент",
    benefit: "Холерик, сангвиник, флегматик или меланхолик — как быстро ты загораешься и сколько общения тебе нужно.",
    meta: "24 утверждения · ≈ 4 минуты · бесплатно",
    access: "Результат сразу в браузере, вход не нужен.",
    cta: "Пройти тест",
    featured: false,
  },
  {
    href: "/privyazannost",
    aboutHref: null,
    aboutLabel: null,
    eyebrow: "Без регистрации",
    title: "Тест на тип привязанности",
    benefit: "Как ты реагируешь на близость и дистанцию: надёжный, тревожный, избегающий или тревожно-избегающий тип.",
    meta: "30 утверждений · ≈ 5 минут · бесплатно",
    access: "Результат сразу в браузере, вход не нужен. Можно пройти вдвоём с партнёром.",
    cta: "Пройти тест",
    featured: false,
  },
] as const;

export default function TestsHubPage() {
  return (
    <main className={`inner-page ${styles.page}`} data-night-entry data-band="night">
      <JsonLd data={webPageJsonLd({ title: TITLE, description: DESCRIPTION, path: PATH })} />
      <section className={styles.hero}>
        <div className={styles.wrap}>
          <Breadcrumbs items={[{ name: "Тесты", path: PATH }]} />
          <header className={styles.intro}>
            <p className={styles.eyebrow}>Грани</p>
            <h1>Тесты личности и совместимости</h1>
            <p className={styles.lead}>
              Выбери тест под задачу. Big Five помогает понять характер, короткие тесты — темперамент и привязанность, а совместимость — сравнить профили пары. Личные результаты видны сразу; для сохранения и общей карты нужен VK ID.
            </p>
          </header>
        </div>
      </section>

      <div className={styles.body}>
        <ul className={styles.list}>
          {TESTS.map((test) => (
            <li key={test.href} className={test.featured ? styles.cardFeatured : styles.card} data-band="night">
              <div className={styles.cardCopy}>
                <p className={styles.cardEyebrow}>{test.eyebrow}</p>
                <h2>{test.title}</h2>
                <p className={styles.benefit}>{test.benefit}</p>
                <p className={styles.meta}>{test.meta}</p>
                <p className={styles.access}>{test.access}</p>
              </div>
              <div className={styles.cardActions}>
                <Link className="button" href={test.href}>
                  {test.cta} <span aria-hidden="true">→</span>
                </Link>
                {test.aboutHref && test.aboutLabel ? (
                  <Link className={styles.secondary} href={test.aboutHref}>
                    {test.aboutLabel}
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
