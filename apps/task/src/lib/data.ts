import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { people, taskGroups, tasks, type Person, type Task, type TaskGroup, type TaskStatus } from "@/db/schema";

export type Lookups = { groups: TaskGroup[]; people: Person[] };

export async function getLookups(): Promise<Lookups> {
  const db = await getDb();
  const [g, p] = await Promise.all([
    db.select().from(taskGroups).orderBy(asc(taskGroups.sortOrder), asc(taskGroups.id)),
    db.select().from(people).orderBy(desc(people.active), asc(people.name)),
  ]);
  return { groups: g, people: p };
}

export type TaskFilter = {
  q?: string;
  groupId?: number;
  assigneeId?: number;
  statuses?: TaskStatus[];
  from?: string;
  to?: string;
  noDate?: boolean;
};

/** Sắp theo ngày, giờ; việc chưa có hạn xếp cuối. */
const ORDER = [
  sql`${tasks.dueDate} asc nulls last`,
  sql`${tasks.dueTime} asc nulls first`,
  asc(tasks.createdAt),
];

export async function listTasks(f: TaskFilter = {}): Promise<Task[]> {
  const db = await getDb();
  const where: SQL[] = [];
  if (f.q) {
    const like = `%${f.q}%`;
    where.push(
      or(
        ilike(tasks.title, like),
        ilike(tasks.customerName, like),
        ilike(tasks.phone, like),
        ilike(tasks.address, like),
        ilike(tasks.description, like),
      )!,
    );
  }
  if (f.groupId) where.push(eq(tasks.groupId, f.groupId));
  if (f.assigneeId) where.push(eq(tasks.assigneeId, f.assigneeId));
  if (f.statuses?.length) where.push(inArray(tasks.status, f.statuses));
  if (f.from) where.push(gte(tasks.dueDate, f.from));
  if (f.to) where.push(lte(tasks.dueDate, f.to));
  if (f.noDate) where.push(isNull(tasks.dueDate));
  return db
    .select()
    .from(tasks)
    .where(where.length ? and(...where) : undefined)
    .orderBy(...ORDER);
}

export async function getTask(id: string): Promise<Task | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id));
  return t ?? null;
}

export async function taskCountsByGroup() {
  const db = await getDb();
  return db
    .select({ groupId: tasks.groupId, count: sql<number>`count(*)::int` })
    .from(tasks)
    .where(inArray(tasks.status, ["todo", "doing"]))
    .groupBy(tasks.groupId);
}
