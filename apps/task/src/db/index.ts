import "server-only";
import path from "node:path";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { DEFAULT_GROUPS } from "./defaults";
import { convertV2IfNeeded } from "./convert-v2";

export type Db = ReturnType<typeof drizzlePostgres<typeof schema>>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

const globalForDb = globalThis as unknown as { mtkDb?: Promise<Db> };

/**
 * Có DATABASE_URL -> Postgres (Supabase). Không có -> PGlite lưu trong thư mục .data,
 * tiện để chạy thử trên máy mà không cần cài gì thêm.
 */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    // prepare: false vì Supabase dùng pooler ở chế độ transaction.
    // Giữ ít kết nối và tự trả lại khi rảnh, để nhiều máy chủ Vercel không giữ hết chỗ của Supabase.
    // connect_timeout: không nối được thì báo lỗi sau 10 giây thay vì treo mãi.
    // max_pipeline: 1 — không gửi dồn nhiều câu lệnh trên một kết nối. Pooler của Supabase (chế độ transaction)
    // xử lý kiểu gửi dồn không ổn định, làm câu lệnh kẹt ở trạng thái "active / ClientRead" và trang quay mãi.
    const client = postgres(url, { prepare: false, max: 3, max_pipeline: 1, idle_timeout: 20, max_lifetime: 300, connect_timeout: 10 });
    return drizzlePostgres(client, { schema });
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { mkdirSync } = await import("node:fs");
  const dir = path.join(process.cwd(), ".data");
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(path.join(dir, "pglite"));
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  await seedDefaults(db as unknown as Db);
  await convertV2IfNeeded(db as never);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!globalForDb.mtkDb) {
    globalForDb.mtkDb = connect().catch((err) => {
      globalForDb.mtkDb = undefined;
      throw err;
    });
  }
  return globalForDb.mtkDb;
}

export async function seedDefaults(db: Db) {
  const existing = await db.select({ id: schema.taskGroups.id }).from(schema.taskGroups).limit(1);
  if (existing.length === 0) {
    await db
      .insert(schema.taskGroups)
      .values(DEFAULT_GROUPS.map((g, i) => ({ ...g, sortOrder: i })));
  }
}
