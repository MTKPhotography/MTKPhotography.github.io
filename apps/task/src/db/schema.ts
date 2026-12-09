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

export const ALBUM_CATEGORIES = ["cuoi", "prewedding", "gia-dinh", "chan-dung", "su-kien", "khac"] as const;
export type AlbumCategory = (typeof ALBUM_CATEGORIES)[number];

/**
 * Album giao ảnh cho khách: ảnh nằm trong một thư mục Google Drive chia sẻ công khai.
 * Khách mở mtkphotography.io.vn/xem-anh/?k=<code> để xem, tải và chọn ảnh.
 */
export const albums = pgTable("albums", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Mã gửi khách, vd: MTK-7KQ4XP */
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  /** Lời nhắn ngắn hiện dưới tên album (không bắt buộc) */
  subtitle: text("subtitle"),
  /** Loại album: quyết định dòng chữ nghiêng và lời cảm ơn cuối trang */
  category: text("category").$type<AlbumCategory>().notNull().default("cuoi"),
  /** Ngày chụp YYYY-MM-DD; trống thì lấy theo ảnh chụp sớm nhất */
  shootDate: date("shoot_date", { mode: "string" }),
  driveFolderId: text("drive_folder_id").notNull(),
  customerName: text("customer_name"),
  phone: text("phone"),
  /** Số ngày lưu trữ tính từ lúc tạo. Hết hạn thì khách không mở được nữa. */
  keepDays: integer("keep_days").notNull().default(60),
  /** Số ảnh khách được chọn. Không có = không giới hạn. */
  maxSelect: integer("max_select"),
  /** Cho khách chọn ảnh gửi studio hay không */
  allowSelect: boolean("allow_select").notNull().default(true),
  allowDownload: boolean("allow_download").notNull().default(true),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Mỗi lần khách bấm "Gửi studio" là một dòng. */
export const albumSelections = pgTable(
  "album_selections",
  {
    id: serial("id").primaryKey(),
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    /** Tên file ảnh khách chọn (đủ đuôi), theo thứ tự trong album */
    files: jsonb("files").$type<string[]>().notNull(),
    note: text("note"),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("album_selections_album_idx").on(t.albumId)],
);

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type TaskGroup = typeof taskGroups.$inferSelect;
export type Person = typeof people.$inferSelect;
export type Album = typeof albums.$inferSelect;
export type AlbumSelection = typeof albumSelections.$inferSelect;
