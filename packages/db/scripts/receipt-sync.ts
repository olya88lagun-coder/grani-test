// Internal docker exec command. No route, listener, queue consumer or payment API.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/schema";
import type { Database } from "../src/types";
import { syncAcceptedReceipt } from "../src/receipt-sync";

async function main() {
  const mode = process.argv[2];
  if (!process.env.DATABASE_URL || !["--probe", "--apply"].includes(mode ?? "")) throw Error();
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 4, onnotice: () => {} });
  try {
    if (mode === "--probe") {
      await sql`select id, yookassa_payment_id, paid_at, product, status, amount_kopecks,
        receipt_sent_at, receipt_email from purchases limit 0`;
      return "GRANI_SYNC_081";
    }
    let buf = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      buf += chunk;
      if (buf.length > 2048) throw Error();
    }
    return await syncAcceptedReceipt(drizzle(sql, { schema }) as unknown as Database, JSON.parse(buf));
  } finally {
    await sql.end({ timeout: 2 });
  }
}
main().then((result) => console.log(result)).catch(() => {
  console.error("GRANI_SYNC_FAILED");
  process.exitCode = 1;
});
