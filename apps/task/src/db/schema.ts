import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** Nhóm việc: Chụp cưới, Pre-wedding, Kỷ yếu... */
export const taskGroups = pgTable("task_groups", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#7d6443"),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** Người phụ trách (chỉ để ghi nhận, không đăng nhập). */
export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role"),
  phone: text("phone"),
  active: boolean("active").notNull().default(true),
});

export const TASK_STATUSES = ["todo", "doing", "done", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_SOURCES = ["manual", "calendar", "ai", "web"] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    groupId: integer("group_id").references(() => taskGroups.id, { onDelete: "set null" }),
    /** Ngày hạn, dạng YYYY-MM-DD (giờ Việt Nam). */
    dueDate: date("due_date", { mode: "string" }),
    /** Giờ hạn, dạng HH:MM. Không có = cả ngày. */
    dueTime: text("due_time"),
    /** Thời lượng (phút), dùng khi đẩy lên Google Calendar. */
    durationMinutes: integer("duration_minutes"),
    customerName: text("customer_name"),
    phone: text("phone"),
    address: text("address"),
    assigneeId: integer("assignee_id").references(() => people.id, { onDelete: "set null" }),
    status: text("status").$type<TaskStatus>().notNull().default("todo"),
    priority: text("priority").$type<"normal" | "high">().notNull().default("normal"),
    source: text("source").$type<TaskSource>().notNull().default("manual"),
    gcalEventId: text("gcal_event_id").unique(),
    gcalSyncedAt: timestamp("gcal_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tasks_due_idx").on(t.dueDate), index("tasks_status_idx").on(t.status)],
);

/** Lưu lại nội dung đã gửi cho AI và kết quả, để tra cứu khi cần. */
export const intakeLogs = pgTable("intake_logs", {
  id: serial("id").primaryKey(),
  inputText: text("input_text"),
  imageCount: integer("image_count").notNull().default(0),
  result: jsonb("result"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Cài đặt dạng key/value: token Google, lịch được chọn, lần đồng bộ cuối... */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type TaskGroup = typeof taskGroups.$inferSelect;
export type Person = typeof people.$inferSelect;
