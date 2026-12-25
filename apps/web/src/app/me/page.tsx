import { getLatestResultId } from "@grani/db";
import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/viewer";

// Куда на странице результата вести: ?to=pairs — сразу к приглашению партнёра (якорь в ссылке теряется на редиректе)
const SECTIONS: Record<string, string> = { pairs: "#pairs" };

export default async function MePage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const { to } = await searchParams;
  const user = await currentUser();
  if (!user) redirect(to === "pairs" ? "/login?to=pairs" : "/login");
  const resultId = await getLatestResultId(getDb(), user.id);
  redirect(resultId ? `/result/${resultId}${SECTIONS[to ?? ""] ?? ""}` : to === "pairs" ? "/test?to=pairs" : "/test");
}
