import { getLatestResultId } from "@grani/db";
import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/viewer";

// Только известные разделы: якорь восстанавливается после входа и редиректа.
const SECTIONS = { pairs: "#pairs", report: "#report" } as const;

export default async function MePage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const { to } = await searchParams;
  const user = await currentUser();
  const section = to === "pairs" || to === "report" ? to : null;
  if (!user) redirect(section ? `/login?to=${section}` : "/login");
  const resultId = await getLatestResultId(getDb(), user.id);
  redirect(resultId ? `/result/${resultId}${section ? SECTIONS[section] : ""}` : to === "pairs" ? "/test?to=pairs" : "/test");
}
