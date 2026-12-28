// Кнопка теста внутри длинной статьи — перед третьим разделом, когда читатель уже втянулся;
// в короткой статье — перед вторым. Возвращает текст до и после места вставки
export function splitForInlineCta(body: string): [string, string] | null {
  const starts = [...body.matchAll(/^## /gm)].map((match) => match.index);
  const at = starts[2] ?? starts[1];
  if (at === undefined) return null;
  return [body.slice(0, at).trimEnd(), body.slice(at)];
}

export type ArticleTestIntent = "pair" | "temperament" | "friends" | "big-five";

// Тематика статьи определяет следующий шаг во всех местах её отображения.
// Явные маршруты защищают наиболее важные статьи и при изменении рубрики.
const PAIR_ARTICLES = new Set([
  "sovmestimost-par", "sovmestimost-tipov", "test-sovmestimosti-dlya-dvoikh",
  "sovmestimost-na-svidaniyah", "big-five-v-otnosheniyah", "kak-ponyat-partnera",
  "raznye-tempy-v-pare", "dengi-v-pare",
]);

export function articleTestIntent(slug: string, tag?: string): ArticleTestIntent {
  if (slug === "kak-menya-vidyat" || slug === "druzhba-i-cherty") return "friends";
  if (slug === "temperament") return "temperament";
  return tag === "Отношения" || PAIR_ARTICLES.has(slug) ? "pair" : "big-five";
}

export const ARTICLE_TEST_CTA = {
  pair: {
    heading: "Насколько сочетаются ваши характеры?",
    href: "/compatibility",
    label: "Тест на совместимость для двоих",
    note: "10 минут каждому. Свой профиль бесплатно и без входа; для сравнения результатов оба входят через VK ID.",
  },
  temperament: {
    heading: "Какой у тебя темперамент?",
    href: "/temperament",
    label: "Пройти тест на темперамент",
    note: "24 утверждения, около 4 минут. Результат сразу и без регистрации.",
  },
  friends: {
    heading: "А как тебя видят друзья?",
    href: "/friends",
    label: "Узнать, как меня видят друзья",
    note: "Сравни свой профиль с анонимной средней оценкой трёх или более друзей. Бесплатно.",
  },
  "big-five": {
    heading: "Хочешь узнать, как эти черты выражены у тебя?",
    href: "/test",
    label: "Пройти тест Big Five бесплатно",
    note: "50 утверждений, около 10 минут. Результат видно сразу; чтобы сохранить или поделиться — войди через VK ID.",
  },
} as const satisfies Record<ArticleTestIntent, { heading: string; href: string; label: string; note: string }>;
