import "server-only";
import { and, desc, eq, gte, inArray, lte, or } from "drizzle-orm";
import { getDb } from "@/db";
import { payrolls, people, shoots, tasks, type Person, type Task } from "@/db/schema";

export type CrewSummary = Person & { monthShows: number; unpaid: number; unpaidCount: number };

/** Danh sách thợ kèm số show trong tháng và lương chưa trả. */
export async function crewSummaries(monthFrom: string, monthTo: string): Promise<CrewSummary[]> {
  const db = await getDb();
  const list = await db.select().from(people).orderBy(desc(people.active), people.name);
  const [direct, viaShoots, unpaid] = await Promise.all([
    db
      .select({ personId: tasks.assigneeId, id: tasks.id })
      .from(tasks)
      .where(and(gte(tasks.dueDate, monthFrom), lte(tasks.dueDate, monthTo), inArray(tasks.status, ["todo", "doing", "done"]))),
    db
      .select({ photo: shoots.photoId, makeup: shoots.makeupId, video: shoots.videoId, id: tasks.id })
      .from(shoots)
      .innerJoin(tasks, eq(tasks.id, shoots.taskId))
      .where(and(gte(tasks.dueDate, monthFrom), lte(tasks.dueDate, monthTo), inArray(tasks.status, ["todo", "doing", "done"]))),
    db.select({ personId: payrolls.personId, amount: payrolls.amount }).from(payrolls).where(eq(payrolls.status, "unpaid")),
  ]);
  return list.map((p) => {
    const ids = new Set<string>();
    for (const t of direct) if (t.personId === p.id) ids.add(t.id);
    for (const s of viaShoots) if ([s.photo, s.makeup, s.video].includes(p.id)) ids.add(s.id);
    const mine = unpaid.filter((u) => u.personId === p.id);
    return { ...p, monthShows: ids.size, unpaid: mine.reduce((s, u) => s + u.amount, 0), unpaidCount: mine.length };
  });
}

/** Một thợ: các việc được giao (trực tiếp hoặc trong ê-kíp buổi chụp) và các khoản lương. */
export async function crewDetail(id: number) {
  const db = await getDb();
  const [person] = await db.select().from(people).where(eq(people.id, id));
  if (!person) return null;
  const shootTaskIds = await db
    .select({ id: shoots.taskId })
    .from(shoots)
    .where(or(eq(shoots.photoId, id), eq(shoots.makeupId, id), eq(shoots.videoId, id)));
  const extra = shootTaskIds.map((s) => s.id).filter((x): x is string => !!x);
  const [jobs, pays] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(extra.length ? or(eq(tasks.assigneeId, id), inArray(tasks.id, extra)) : eq(tasks.assigneeId, id))
      .orderBy(desc(tasks.dueDate)),
    db.select().from(payrolls).where(eq(payrolls.personId, id)).orderBy(desc(payrolls.createdAt)),
  ]);
  return { person, jobs: jobs as Task[], pays };
}
