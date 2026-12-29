import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { readFriendVisit } from "../visit";
import styles from "../friend.module.css";

export const metadata: Metadata = { title: "Спасибо за ответы", robots: { index: false, follow: false } };

export default async function FriendDonePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const visit = await readFriendVisit(token);
  if (visit.state === "missing") notFound();
  if (visit.state !== "answered") redirect(`/f/${token}`);
  return (
    <main className={styles.page} data-palette="friends">
      <section className={styles.hero} data-friend-done>
        <span className={styles.doneMark} aria-hidden="true">✓</span>
        <p className="eyebrow">Ответы сохранены</p>
        <h1>Спасибо за честный взгляд!</h1>
        <p>Твой вклад учтён. Друг увидит только среднюю оценку участников, когда ответят хотя бы трое. Повторно проходить эту анкету не нужно.</p>
      </section>
      <section className={styles.next}>
        <h2>А каким тебя видят друзья?</h2>
        <p>Получи свой профиль Big Five бесплатно и пригласи близких. 50 утверждений, около 10 минут, регистрация понадобится только для сохранения и приглашения.</p>
        <Link className="button" href="/test?to=friends">Узнать, как меня видят →</Link>
        <Link className={styles.more} href="/friends">Как работает сравнение</Link>
      </section>
    </main>
  );
}
