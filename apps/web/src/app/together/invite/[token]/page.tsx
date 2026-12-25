import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { getTogetherInvitePreview } from "@/server/together-service";
import { currentUser } from "@/server/viewer";
import { InviteJoin } from "../../InviteJoin";
import { InvitePreview } from "../../InvitePreview";
import "../../together-cards.css";
import flowStyles from "../../together-flow.module.css";

export const dynamic = "force-dynamic";

// Ссылка личная: не индексируется и не передаётся в Referer на другие сайты
export const metadata: Metadata = { title: "Приглашение во Вдвоём", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function TogetherInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (getEnv().together.mode === "off") notFound();
  const user = await currentUser();
  const preview = await getTogetherInvitePreview({ db: getDb(), now: () => new Date(), appUrl: getEnv().APP_URL }, token, user?.id);
  const valid = preview.valid;

  return (
    <main className={flowStyles.flow} data-palette="pair" data-band="night" data-night-entry>
      <div className="page stack">
        <p className="eyebrow">Грани · Вдвоём</p>
        {!valid && (
          <section className="card stack together-flow-card">
            <h1 className="display">Эта ссылка сейчас недоступна</h1>
            <p className="lead">Она могла истечь, быть заменена или уже использована. Попросите партнёра отправить новое приглашение.</p>
            <Link className="button button--block" href="/together">Вернуться во Вдвоём</Link>
          </section>
        )}
        {preview.valid && (
          <InvitePreview inviterName={preview.inviterName} note={preview.note} prompt={preview.firstQuestion.prompt} />
        )}
        {valid && !user && (
          <section className="card stack together-flow-card">
            <h1 className="display">Время для вас двоих</h1>
            <p className="lead">Войдите в свой аккаунт через VK ID. После входа отправьте запрос, а партнёр подтвердит ваше имя. После этого откроются три бесплатные карточки на двоих.</p>
            <a className="button button--block" href={`/api/together/enter?next=invite&token=${encodeURIComponent(token)}`}>
              Войти и продолжить через VK ID
            </a>
            <p className="muted">До подтверждения вы не получаете доступа к общим материалам. Личные данные пары по ссылке не раскрываются.</p>
          </section>
        )}
        {valid && user && <InviteJoin token={token} initiallyRequested={preview.valid && preview.requested} />}
      </div>
    </main>
  );
}
