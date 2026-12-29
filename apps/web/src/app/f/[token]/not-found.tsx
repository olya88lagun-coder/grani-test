import Link from "next/link";
import styles from "./friend.module.css";
export default function FriendNotFound() {
  return <main className={styles.page} data-palette="friends"><section className={styles.hero}>
    <h1>Приглашение не найдено</h1><p>Возможно, ссылка неполная или приглашение больше недоступно. Попроси друга прислать актуальную ссылку.</p><Link className="button" href="/friends">О сравнении с друзьями →</Link>
  </section></main>;
}
