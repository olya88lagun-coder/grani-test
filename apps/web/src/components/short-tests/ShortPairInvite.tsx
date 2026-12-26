import Link from "next/link";
import { InviteLink } from "@/components/InviteLink";
import { AttachmentPairArt } from "./AttachmentPairArt";
import styles from "./attachment-pair.module.css";

type ActivePair = { id: string; partnerFirstName: string };

// Блок «Пройти вдвоём» на сохранённом результате: ссылка для партнёра и уже собранные пары. Вёрстка — за Codex
export function ShortPairInvite({ shortResultId, title, pairs }: { shortResultId: string; title: string; pairs: readonly ActivePair[] }) {
  return (
    <section id="pair" className={styles.invitePanel} data-band="night" aria-labelledby="pair-invite">
      <div className={styles.inviteCopy}>
        <h2 id="pair-invite">{title}</h2>
        <ol className={styles.inviteSteps} aria-label="Как получить карту пары">
          <li>Получите ссылку и поделитесь ею с партнёром.</li>
          <li>Партнёр пройдёт тест и согласится объединить результаты.</li>
          <li>Ваша общая карта появится здесь. Оплачивать её не нужно.</li>
        </ol>
        <InviteLink
          endpoint="/api/short-pairs/invites"
          body={{ shortResultId }}
          initialUrl={null}
          getLabel="Получить ссылку для партнёра"
          shareTitle="Пройдём тест на тип привязанности вдвоём?"
          shareGoal="attachment_invite"
        />
        {pairs.length > 0 && (
          <ul className={styles.activePairs} role="list" aria-label="Ваши пары">
            {pairs.map((pair) => (
              <li key={pair.id}>
                <Link href={`/short-pair/${pair.id}`}>Карта пары: вы и {pair.partnerFirstName}</Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AttachmentPairArt />
    </section>
  );
}
