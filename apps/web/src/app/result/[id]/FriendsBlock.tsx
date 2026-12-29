import { FriendsInvitation } from "./FriendsInvitation";
import type { GemAssetDir } from "@/lib/gem-assets";
import { FriendsComparison } from "./FriendsComparison";
import { FriendsStones } from "./FriendsStones";
import { buildFriendsView } from "@/lib/friends-view";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { getFriendsSummary } from "@/server/friends-service";

export async function FriendsBlock({ resultId, dir }: { resultId: string; dir: GemAssetDir }) {
  const summary = await getFriendsSummary(getDb(), resultId);
  const view = buildFriendsView(summary, getEnv().APP_URL);
  const shareUrl = view.state === "no_link" ? null : view.shareUrl;

  return (
    <section className="card stack result-block" aria-labelledby="friends">
      <p className="eyebrow">Как тебя видят другие</p>
      <h2 id="friends">{view.state === "ready" ? "Твой взгляд и взгляд друзей" : "Узнай, как тебя видят друзья"}</h2>
      {view.state !== "ready" && (
        <p className="lead">Отправь одну ссылку трём друзьям или больше. Они ответят на 20 вопросов о тебе за три минуты, без регистрации. Ты увидишь только общее среднее по пяти чертам.</p>
      )}
      {view.state !== "ready" && <FriendsInvitation resultId={resultId} initialUrl={shareUrl} count={summary.friendsCount} />}
      {view.state !== "ready" && <FriendsStones dir={dir} count={summary.friendsCount} />}
      {view.state === "ready" && <FriendsComparison view={view} />}

      {view.state === "ready" && <FriendsInvitation resultId={resultId} initialUrl={shareUrl} count={summary.friendsCount} ready />}
    </section>
  );
}
