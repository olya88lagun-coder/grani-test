import { BORDERLINE_MAX, BORDERLINE_MIN, FRIEND_DIFF_THRESHOLD, MIN_FRIENDS, TRAITS, TYPE_THRESHOLD } from "@grani/core";
import { FRIEND_ITEMS, METHOD_SOURCES, SELF_ITEMS } from "@grani/content";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { NightClosing, NightHero } from "@/components/NightHero";
import { SourceList } from "@/components/SourceList";
import styles from "./about.module.css";
import { TestCta } from "@/components/TestCta";
import { publicMetadata, webPageJsonLd } from "@/lib/seo";

const TITLE = "О проекте и методике";
const DESCRIPTION =
  "Как устроен тест «Грани»: опросник IPIP-50, подсчёт баллов, 16 типов, оценка друзьями и совместимость пары. Источники и честно о том, чего тест не умеет.";

export const metadata = publicMetadata({ title: `${TITLE} «Граней»`, description: DESCRIPTION, path: "/about" });

// Числа в тексте берутся из тех же констант, по которым считает код, — описание не разойдётся с механикой
const SELF_PER_TRAIT = SELF_ITEMS.length / TRAITS.length;
const FRIEND_PER_TRAIT = FRIEND_ITEMS.length / TRAITS.length;

export default function AboutPage() {
  return (
    <main data-night-entry>
      <NightHero title={TITLE} eyebrow="Методика" breadcrumbs={<Breadcrumbs items={[{ name: TITLE, path: "/about" }]} />}>
        <p>
          «Грани» — бесплатный тест личности по модели «Большая пятёрка». Здесь описано, откуда взяты вопросы, как считаются баллы, тип,
          оценка друзьями и совместимость, и где у теста границы. Кто отвечает за сайт — на странице <Link href="/contacts">контактов</Link>.
        </p>
        <ul className={styles.facts} aria-label="Коротко о методике">
          <li><strong>{SELF_ITEMS.length}</strong><span>утверждений в опроснике</span></li>
          <li><strong>{TRAITS.length}</strong><span>черт личности</span></li>
          <li><strong>16</strong><span>типов «Граней»</span></li>
          <li><strong>0–100</strong><span>шкала по каждой черте</span></li>
        </ul>
      </NightHero>
      <div className={styles.body}>
        <nav className={styles.contents} aria-label="Содержание">
          <p className={styles.contentsTitle}>Содержание</p>
          <ul>
            <li><a href="#questionnaire">Опросник</a></li>
            <li><a href="#scoring">Как считаются баллы</a></li>
            <li><a href="#type">Как получается тип</a></li>
            <li><a href="#friends">Как меня видят другие</a></li>
            <li><a href="#pair">Совместимость пары</a></li>
            <li><a href="#reports">Платные разборы</a></li>
            <li><a href="#limits">Ограничения</a></li>
          </ul>
        </nav>
        <article className={styles.article}>
          <section id="questionnaire" className={styles.section} aria-labelledby="questionnaire-title">
            <span className={styles.num} aria-hidden="true">01</span>
            <div className={styles.sectionBody}>
              <h2 id="questionnaire-title">Опросник</h2>
            <p>
              Тест построен на опроснике IPIP-50 из открытого международного банка утверждений о личности —{" "}
              <a href="https://ipip.ori.org/" target="_blank" rel="noopener">
                International Personality Item Pool
              </a>
              . В нём {SELF_ITEMS.length} утверждений, по {SELF_PER_TRAIT} на каждую из пяти черт: открытость опыту, добросовестность,
              экстраверсию, доброжелательность и эмоциональную устойчивость. Часть утверждений обратные — согласие с ними снижает балл, чтобы
              результат меньше зависел от привычки соглашаться со всем подряд.
            </p>
            <p>
              Русские формулировки сделаны для «Граней» по оригинальным утверждениям. Отдельную проверку на российской выборке этот перевод не
              проходил, поэтому тест не сравнивает тебя с «нормой» населения — только показывает, как ты сам описываешь себя. О модели подробнее — в
              статье <Link href="/articles/big-five">«Большая пятёрка»</Link>.
            </p>
            </div>
          </section>
          <section id="scoring" className={styles.section} aria-labelledby="scoring-title">
            <span className={styles.num} aria-hidden="true">02</span>
            <div className={styles.sectionBody}>
              <h2 id="scoring-title">Как считаются баллы</h2>
            <p>
              На каждое утверждение отвечаешь по шкале из пяти вариантов — от «совсем не про меня» до «точно про меня». Ответы на обратные
              утверждения переворачиваются, затем ответы по каждой черте складываются и переводятся в шкалу от 0 до 100: 0 — самый низкий возможный
              ответ на все утверждения черты, 100 — самый высокий.
            </p>
            <p>
              Это не процентиль: балл 70 не значит, что ты «выше 70% людей». Он показывает, насколько ты согласен с утверждениями этой черты.
            </p>
            </div>
          </section>
          <section id="type" className={styles.section} aria-labelledby="type-title">
            <span className={styles.num} aria-hidden="true">03</span>
            <div className={styles.sectionBody}>
              <h2 id="type-title">Как получается тип</h2>
            <p>
              Тип складывается из четырёх черт — открытости, добросовестности, экстраверсии и доброжелательности. Балл {TYPE_THRESHOLD} и выше
              — высокий полюс, ниже — низкий. Два полюса у четырёх черт дают <Link href="/types">16 типов</Link>. Пятая черта, эмоциональная
              устойчивость, делит каждый тип на спокойный и чувствительный вариант.
            </p>
            <p>
              Баллы от {BORDERLINE_MIN} до {BORDERLINE_MAX} отмечаются как пограничные: черта выражена средне, и при повторном прохождении тип может
              смениться. Поэтому рядом с типом всегда показаны сами баллы — они точнее короткого названия.
            </p>
            </div>
          </section>
          <section id="friends" className={styles.section} aria-labelledby="friends-title">
            <span className={styles.num} aria-hidden="true">04</span>
            <div className={styles.sectionBody}>
              <h2 id="friends-title">Как меня видят другие</h2>
            <p>
              После теста можно отправить друзьям анкету из {FRIEND_ITEMS.length} утверждений о тебе — по {FRIEND_PER_TRAIT} на каждую черту. Это
              те же утверждения опросника, переписанные от третьего лица, поэтому взгляд друзей сравнивается с твоими ответами на них же.
            </p>
            <p>
              Друзья отвечают анонимно. Отдельные ответы не показываются никогда — только среднее, и только когда ответят хотя бы {MIN_FRIENDS}{" "}
              человека. Расхождение больше {FRIEND_DIFF_THRESHOLD} баллов по черте отмечается как заметное. Почему взгляды расходятся — в статье{" "}
              <Link href="/articles/kak-menya-vidyat">«Как меня видят другие»</Link>.
            </p>
            </div>
          </section>
          <section id="pair" className={styles.section} aria-labelledby="pair-title">
            <span className={styles.num} aria-hidden="true">05</span>
            <div className={styles.sectionBody}>
              <h2 id="pair-title">Совместимость пары</h2>
            <p>
              <Link href="/compatibility">Процент совместимости</Link> складывается из двух равных частей. Первая — ресурс пары: средний балл
              доброжелательности и эмоциональной устойчивости обоих партнёров. Вторая — похожесть: насколько близки ваши баллы по открытости,
              экстраверсии и добросовестности.
            </p>
            <p>
              Такое устройство опирается на исследования, в которых удовлетворённость отношениями сильнее связана с чертами каждого партнёра, чем с
              их похожестью. Но сами веса и границы уровней — решение «Граней», а не утверждённая научная шкала. Процент — повод для разговора, а не
              прогноз для отношений.
            </p>
            </div>
          </section>
          <section id="reports" className={styles.section} aria-labelledby="reports-title">
            <span className={styles.num} aria-hidden="true">06</span>
            <div className={styles.sectionBody}>
              <h2 id="reports-title">Платные разборы</h2>
            <p>
              Текст подробного разбора готовит сервис ИИ (DeepSeek через Yandex Cloud, YandexGPT или GigaChat). Ему передаются только баллы, уровни черт и готовые тексты
              «Граней» — без имени и контактов. Ответ проверяется автоматически: если он не в нужном формате или касается тем, которые разборы не
              обсуждают, используется заранее написанный текст. Цены и условия — в <Link href="/offer">оферте</Link>.
            </p>
            </div>
          </section>
          <section id="limits" className={styles.section} aria-labelledby="limits-title">
            <span className={styles.num} aria-hidden="true">07</span>
            <div className={styles.sectionBody}>
              <h2 id="limits-title">Ограничения</h2>
            <ul>
              <li>Результат — это самоописание: он зависит от того, как ты видишь себя и в каком состоянии отвечаешь.</li>
              <li>Тест — материал для самопознания, а не психологическое заключение и не медицинская оценка.</li>
              <li>Результаты не подходят для отбора на работу и любых решений о других людях.</li>
              <li>Баллы не сравниваются с нормами населения: русский перевод не нормирован.</li>
              <li>Если тебе плохо и трудно справляться, лучше обратиться к специалисту, а не искать ответ в опроснике.</li>
            </ul>
            </div>
          </section>
          <div className={styles.sources}>
            <SourceList sources={METHOD_SOURCES} />
          </div>
          <JsonLd data={webPageJsonLd({ title: TITLE, description: DESCRIPTION, path: "/about", type: "AboutPage" })} />
        </article>
      </div>
      <NightClosing><TestCta /></NightClosing>
    </main>
  );
}
