import Link from "next/link";
import { GoalLink } from "@/components/GoalLink";
import { GoalOnView } from "@/components/GoalOnView";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { faqJsonLd, publicMetadata, webPageJsonLd } from "@/lib/seo";
import styles from "./friends.module.css";

const PATH = "/friends";
const TITLE = "Как меня видят друзья — бесплатный тест личности и взгляд со стороны";
const DESCRIPTION = "Узнай, как друзья видят твой характер. Пройди Big Five, отправь друзьям анонимную анкету из 20 вопросов и сравни пять черт после трёх ответов.";
export const metadata = publicMetadata({ title: TITLE, description: DESCRIPTION, path: PATH });

const FAQ = [
  { question: "Нужно ли друзьям регистрироваться?", answer: "Нет. Они открывают твою личную ссылку и отвечают на 20 утверждений о тебе. Обычно это занимает около трёх минут." },
  { question: "Сколько друзей нужно пригласить?", answer: "Для сравнения нужны ответы минимум трёх человек. Можно пригласить больше. Пока ответов меньше трёх, виден только их счётчик." },
  { question: "Увижу ли я, кто и как ответил?", answer: "Нет. В результате отображается только обобщённая оценка по пяти чертам, без имён и отдельных ответов. Не проси друзей раскрывать свои ответы." },
  { question: "Это бесплатно?", answer: "Да. Личный профиль Big Five и сравнение с друзьями доступны бесплатно. Для сохранения профиля и получения ссылки нужен вход через VK ID." },
  { question: "Что означает разница в баллах?", answer: "Вы наблюдаете себя в разных ситуациях. Разница — повод задуматься, а не оценка того, кто прав. Это инструмент самопознания, не диагноз и не рейтинг личности." },
];

const EXAMPLE = [
  { label: "Открытость опыту", self: 70, friends: 72 },
  { label: "Добросовестность", self: 49, friends: 71 },
  { label: "Экстраверсия", self: 64, friends: 48 },
  { label: "Доброжелательность", self: 79, friends: 80 },
  { label: "Эмоциональная устойчивость", self: 55, friends: 66 },
];

function Actions() {
  return <div className={styles.actions}>
    <GoalLink className="button" href="/test?to=friends" goal="friends_test_click">Начать бесплатный тест <span aria-hidden="true">→</span></GoalLink>
    <GoalLink className="button button--ghost" href="/me?to=friends" goal="friends_invite_click">Уже прошли — позвать друзей</GoalLink>
  </div>;
}

export default function FriendsPage() {
  return (
    <main className={`inner-page ${styles.page}`} data-night-entry data-band="night">
      <GoalOnView goal="friends_landing_view" />
      <JsonLd data={webPageJsonLd({ title: TITLE, description: DESCRIPTION, path: PATH })} />
      <JsonLd data={faqJsonLd(FAQ)} />
      <div className={styles.wrap}>
        <Breadcrumbs items={[{ name: "Тесты", path: "/tests" }, { name: "Как меня видят друзья", path: PATH }]} />
        <section className={styles.hero} aria-labelledby="friends-title">
          <div>
            <p className="eyebrow">Взгляд со стороны</p>
            <h1 id="friends-title" className="display">Как меня видят друзья?</h1>
            <p className={styles.lead}>Сравни свои пять черт характера с тем, как их замечают близкие. Не угадывай — попроси друзей ответить на короткую анонимную анкету.</p>
            <ul className={styles.tags}><li>Бесплатно</li><li>Без входа для друзей</li><li>От 3 ответов</li></ul>
            <Actions />
            <p className={styles.note}>Сам тест — около 10 минут. Для личной ссылки сохрани профиль через VK ID.</p>
          </div>
          <aside className={styles.preview} aria-label="Пример сравнения">
            <p className="eyebrow">Пример · вымышленные ответы</p>
            <h2>Что заметно со стороны</h2>
            <div className={styles.legend}><span>● Ты</span><span>● Друзья</span></div>
            {EXAMPLE.map(row => <div className={styles.scale} key={row.label}>
              <h3>{row.label}</h3>
              <div className={styles.bar}><span className={styles.track}><span style={{width: row.self + "%"}} /></span><b aria-label={`Ты: ${row.self} из 100`}>{row.self}</b></div>
              <div className={`${styles.bar} ${styles.friendBar}`}><span className={styles.track}><span style={{width: row.friends + "%"}} /></span><b aria-label={`Друзья: ${row.friends} из 100`}>{row.friends}</b></div>
            </div>)}
            <p className={styles.note}>Например, друзья замечают больше организованности, чем человек замечает в себе. Это не оценка качества личности.</p>
          </aside>
        </section>
        <section className={styles.section} aria-labelledby="friends-steps">
          <h2 id="friends-steps">Три шага к сравнению</h2>
          <ol className={styles.steps}>
            <li><h3>Ответь за себя</h3><p>Пройди Big Five: 50 утверждений о привычном поведении, свой профиль виден сразу.</p></li>
            <li><h3>Поделись ссылкой</h3><p>Войди через VK ID и отправь личную ссылку друзьям. Им потребуется около трёх минут.</p></li>
            <li><h3>Сравни взгляды</h3><p>После трёх ответов в твоём результате появится средняя оценка друзей по пяти чертам.</p></li>
          </ol>
        </section>
        <section className={styles.section} aria-labelledby="friends-faq">
          <h2 id="friends-faq">Частые вопросы</h2>
          <div className={styles.faq}>{FAQ.map(item => <details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div>
        </section>
        <section className={styles.closing}>
          <h2>Начни со своего профиля</h2>
          <Actions />
          <p><Link href="/articles/kak-menya-vidyat">Какие вопросы задать друзьям и как принять обратную связь</Link> · <Link href="/big-five-test">О тесте Big Five</Link></p>
        </section>
      </div>
    </main>
  );
}
