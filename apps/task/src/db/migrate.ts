/**
 * Chạy migration lên Postgres thật (Supabase). Được gọi tự động trong `npm run build`.
 * Khi không có DATABASE_URL thì bỏ qua (bản chạy local tự migrate khi mở app).
 */
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import * as schema from "./schema";
import { DEFAULT_GROUPS } from "./defaults";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("[db] Không có DATABASE_URL, bỏ qua migration.");
    return;
  }
  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  const existing = await db.select({ id: schema.taskGroups.id }).from(schema.taskGroups).limit(1);
  if (existing.length === 0) {
    await db.insert(schema.taskGroups).values(DEFAULT_GROUPS.map((g, i) => ({ ...g, sortOrder: i })));
  }
  await client.end();
  console.log("[db] Migration xong.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
