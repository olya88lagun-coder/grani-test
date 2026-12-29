import { cookies } from "next/headers";
import { getDb } from "@/server/db";
import { DEVICE_COOKIE } from "@/server/device";
import { getEnv } from "@/server/env";
import { getFriendVisit } from "@/server/friends-service";
import { currentUser } from "@/server/viewer";

export async function readFriendVisit(token: string) {
  const [viewer, store] = await Promise.all([currentUser(), cookies()]);
  return getFriendVisit(getDb(), getEnv().SESSION_SECRET, token, viewer?.id ?? null, store.get(DEVICE_COOKIE)?.value);
}
