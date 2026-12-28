import { SELF_ITEMS, typeTexts } from "@grani/content";
import { getLibrary } from "@grani/content/data";
import { ALL_TYPE_CODES, type TypeCode } from "@grani/core";
import type { Metadata } from "next";
import { BigFiveTestRunner } from "@/components/BigFiveTestRunner";
import styles from "./test.module.css";

// Анкета не для поиска: SEO-лендинг — /big-five-test; robots.txt тоже Disallow: /test
export const metadata: Metadata = { title: "Тест", robots: { index: false, follow: true } };

export default async function TestPage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const { to } = await searchParams;
  const pairIntent = to === "pairs";
  const friendsIntent = to === "friends";
  const items = SELF_ITEMS.map(({ id, text }) => ({ id, text }));
  const crystalKeys = SELF_ITEMS.map(({ id, trait, reversed }) => ({ id, trait, reversed }));
  // Отправляем только 16 коротких публичных описаний, а не библиотеку платных текстов.
  const library = getLibrary();
  const summaries = Object.fromEntries(ALL_TYPE_CODES.map(code => [code, typeTexts(library, code).short])) as Record<TypeCode, string>;
  return (
    <main className={styles.page} data-night-entry data-band="night">
      <div className={styles.container}>
        <BigFiveTestRunner items={items} crystalKeys={crystalKeys} summaries={summaries} pairIntent={pairIntent} friendsIntent={friendsIntent} />
      </div>
    </main>
  );
}
