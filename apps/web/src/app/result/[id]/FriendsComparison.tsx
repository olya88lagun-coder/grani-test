import { FRIEND_DIFF_THRESHOLD } from "@grani/core";
import { GoalOnView } from "@/components/GoalOnView";
import type { FriendRow, FriendsView } from "@/lib/friends-view";
import styles from "./friends-comparison.module.css";

function delta(row: FriendRow) {
  return row.diff > 0 ? "+" + row.diff : row.diff < 0 ? "−" + Math.abs(row.diff) : "0";
}

export function FriendsComparison({ view }: { view: Extract<FriendsView, { state: "ready" }> }) {
  const { rows, closest, largestDifference } = view;
  const allEqual = rows.every(row => row.diff === 0);
  return (
    <div className={styles.root} data-friends-comparison>
      <GoalOnView goal="fx_friends_seen" />
      <GoalOnView goal="friends_comparison_view" targetId="friends-comparison-title" />
      <div className={styles.intro}>
        <p className={styles.counter}>{view.counter} · средняя оценка</p>
        <p>{view.summary}</p>
        <p className={styles.small}>Сравниваем ответы на одни и те же 20 вопросов по шкале 0–100, а не твой результат по всем 50 вопросам Big Five.</p>
      </div>
      <div className={styles.insights}>
        <article className={styles.insight}>
          <p className={styles.small}>{allEqual ? "Совпадение по всем шкалам" : "Одна из самых близких оценок"}</p>
          <h3>{allEqual ? "Все пять черт" : closest.label}</h3>
          <strong>{allEqual ? "0" : Math.abs(closest.diff)} <span>баллов разницы</span></strong>
          <p>Близкие средние оценки не означают, что каждый друг воспринимает тебя одинаково.</p>
        </article>
        <article className={styles.insight}>
          <p className={styles.small}>{largestDifference ? "Одно из самых заметных различий" : "Заметных различий нет"}</p>
          <h3>{largestDifference ? largestDifference.label : "Взгляды близки"}</h3>
          {largestDifference ? <><strong>{delta(largestDifference)} <span>баллов у друзей</span></strong><p>{largestDifference.interpretation}</p></> : <p>Ни одна разница не превышает {FRIEND_DIFF_THRESHOLD} баллов. Не нужно искать несоответствия там, где их не видно.</p>}
        </article>
      </div>
      <div className={styles.chart}>
        <h3 id="friends-comparison-title">Сравнение по пяти чертам</h3>
        <p className={styles.small}>Разница = среднее друзей минус твоя оценка. Чем длиннее полоса, тем выше балл по этой черте.</p>
        <div className={styles.legend}><span><i className={styles.selfKey} />Твоя оценка</span><span><i className={styles.friendKey} />Среднее друзей</span></div>
        <div className={styles.axis} aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        {rows.map(row => <article className={styles.row} key={row.trait} data-friend-trait={row.trait}>
          <div className={styles.rowHead}>
            <h4>{row.label}</h4>
            <span className={styles.delta} data-notable={row.notable}>Разница {delta(row)}</span>
          </div>
          <div className={styles.bar} role="group" aria-label={"Твоя оценка: " + row.self + " из 100"}>
            <span>Ты</span><div className={styles.track} aria-hidden="true"><div className={styles.selfFill} style={{ width: row.self + "%" }} /></div><b>{row.self}</b>
          </div>
          <div className={styles.bar} role="group" aria-label={"Среднее друзей: " + row.friends + " из 100"}>
            <span>Друзья</span><div className={styles.track} aria-hidden="true"><div className={styles.friendFill} style={{ width: row.friends + "%" }} /></div><b>{row.friends}</b>
          </div>
          <p className={styles.reading}>{row.interpretation}</p>
        </article>)}
      </div>
      <div className={styles.reflect}>
        <h3>О чём можно поговорить</h3>
        {largestDifference ? <p>Если хочется обсудить разницу по шкале «{largestDifference.label.toLowerCase()}», спроси близкого: «{largestDifference.question}»</p> : <p>Попроси близкого вспомнить пример, когда особенно проявилась одна из твоих черт. Конкретные ситуации дают больше, чем просто цифры.</p>}
        <p className={styles.small}>Здесь нет правильной или неправильной оценки. Взгляд друзей зависит от ситуаций и круга общения, а среднее трёх человек может меняться по мере новых ответов.</p>
        <details><summary>Как читать сравнение</summary><p>Разница больше {FRIEND_DIFF_THRESHOLD} баллов выделяется как ориентир для размышления, а не как статистически значимое различие. Показываем только среднее со всех ответов, без имён и отдельных анкет. Это инструмент самонаблюдения, не диагноз.</p></details>
      </div>
    </div>
  );
}
