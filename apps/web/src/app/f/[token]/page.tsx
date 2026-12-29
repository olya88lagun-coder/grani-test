import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Questionnaire } from "@/components/Questionnaire";
import { readFriendVisit } from "./visit";
import styles from "./friend.module.css";

export const metadata: Metadata = { title: "Вопросы от друга", robots: { index: false, follow: false } };
const FRIEND_PAGE_SIZE = 4;

export default async function FriendPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const visit = await readFriendVisit(token);
  if (visit.state === "missing") notFound();
  if (visit.state === "answered") redirect(`/f/${token}/done`);
  if (visit.state === "owner") return (
    <main className={styles.page} data-palette="friends">
      <section className={styles.hero}>
        <p className="eyebrow">Как тебя видят другие</p>
        <h1>Это твоя ссылка</h1>
        <p>По ней отвечают друзья, а не ты. Когда ответят трое, в твоём профиле откроется сравнение.</p>
        <Link className="button" href={`/result/${visit.resultId}#friends`}>Вернуться к приглашениям →</Link>
      </section>
    </main>
  );
  const { page } = visit;
  return (
    <main className={styles.page} data-palette="friends">
      <section className={styles.hero}>
        <p className="eyebrow">Вопросы от друга</p>
        <h1>{page.ownerFirstName} ждёт твоего взгляда со стороны</h1>
        <p>Оцени, насколько утверждения похожи на человека, который прислал ссылку. Отвечай по своему опыту общения, а не так, как, по-твоему, хотелось бы услышать.</p>
        <ul className={styles.tags}><li>20 вопросов</li><li>Около 3 минут</li><li>Без регистрации</li></ul>
        <details className={styles.privacy}>
          <summary>Как устроена анонимность</summary>
          <p>Друг не увидит твоё имя или отдельные ответы — только средние баллы после минимум трёх ответов. Сайт хранит техническую метку браузера, чтобы не засчитывать повторные ответы. <Link href="/privacy">Политика обработки данных</Link>.</p>
        </details>
      </section>
      <Questionnaire items={page.items} storageKey={`grani:friend:${token}`} submitUrl={`/api/f/${token}`} submitLabel="Отправить анонимные ответы" pageSize={FRIEND_PAGE_SIZE} startGoal="friend_questionnaire_start" finishGoal="friend_answered" screenHeading="h2" friendsLayout />
    </main>
  );
}
