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
import type { PackageKind, TaskKind } from "../lib/task-kinds";

export { PACKAGE_KIND_LABEL, PACKAGE_KINDS, TASK_KINDS, type PackageKind, type TaskKind } from "../lib/task-kinds";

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
    /** studio = show của khách MTK, partner = show tiệm đối tác thuê MTK */
    kind: text("kind").$type<TaskKind>().notNull().default("studio"),
    partnerId: uuid("partner_id").references(() => partnerContracts.id, { onDelete: "set null" }),
    packageKind: text("package_kind").$type<PackageKind>(),
    /** Đơn giá (đồng): tính vào doanh thu tháng theo ngày làm */
    price: integer("price").notNull().default(0),
    /** Lương thợ phụ trách (đồng): cộng vào Lương khi việc Xong */
    crewFee: integer("crew_fee").notNull().default(0),
    brideName: text("bride_name"),
    bridePhone: text("bride_phone"),
    groomName: text("groom_name"),
    groomPhone: text("groom_phone"),
    brideAddress: text("bride_address"),
    groomAddress: text("groom_address"),
    /** Lúc bấm "Đã thanh toán". Chỉ việc đã thanh toán mới cộng vào doanh thu tháng. */
    paidAt: timestamp("paid_at", { withTimezone: true }),
    payrollSynced: boolean("payroll_synced").notNull().default(false),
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

// ================= Hợp đồng, thu tiền, lương =================

/** Kiểu địa điểm của gói: 1 địa điểm chụp, hoặc 2 địa chỉ nhà Cô dâu / nhà Chú rể (phóng sự cưới). */
export const LOCATION_MODES = ["single", "bride_groom"] as const;
export type LocationMode = (typeof LOCATION_MODES)[number];

/** Gói dịch vụ, bạn tự thêm/sửa trong Cài đặt. */
export const servicePackages = pgTable("service_packages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** Giá mặc định (đồng), tự điền khi chọn gói */
  defaultPrice: integer("default_price").notNull().default(0),
  locationMode: text("location_mode").$type<LocationMode>().notNull().default("single"),
  /** Địa điểm điền sẵn cho gói 1 địa điểm (vd: Studio MTK) */
  defaultLocation: text("default_location"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const CONTRACT_STATUSES = ["active", "done", "cancelled"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

/** Hợp đồng khách lẻ. Số tiền đã thu tính từ payment_logs, không lưu riêng. */
export const contracts = pgTable(
  "contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Mã HĐ, vd: MTK-2612-01 */
    code: text("code").notNull().unique(),
    clientName: text("client_name").notNull(),
    phone: text("phone"),
    packageId: integer("package_id").references(() => servicePackages.id, { onDelete: "set null" }),
    /** Tên gói lúc tạo hợp đồng (giữ lại dù sau này gói đổi tên hoặc bị xoá) */
    packageName: text("package_name").notNull(),
    locationMode: text("location_mode").$type<LocationMode>().notNull().default("single"),
    totalAmount: integer("total_amount").notNull().default(0),
    notes: text("notes"),
    status: text("status").$type<ContractStatus>().notNull().default("active"),
    /** Việc "Tư vấn khách" (từ website) đã chuyển thành hợp đồng này */
    sourceTaskId: uuid("source_task_id").references(() => tasks.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contracts_created_idx").on(t.createdAt)],
);

export const CREW_ROLES = ["photo", "makeup", "video"] as const;
export type CrewRole = (typeof CREW_ROLES)[number];

/**
 * Buổi chụp của hợp đồng. Mỗi buổi gắn với một công việc (task) để hiện trong Lịch
 * và đồng bộ Google Calendar. Ngày giờ lấy theo task khi còn liên kết.
 */
export const shoots = pgTable(
  "shoots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Tên buổi, vd: "Pre-wedding", "Ngày cưới" (không bắt buộc) */
    label: text("label"),
    /** 1 địa điểm, hoặc 2 địa chỉ nhà Cô dâu / nhà Chú rể (phóng sự cưới) */
    locationMode: text("location_mode").$type<LocationMode>().notNull().default("single"),
    shootDate: date("shoot_date", { mode: "string" }),
    shootTime: text("shoot_time"),
    durationMinutes: integer("duration_minutes"),
    location: text("location"),
    brideLocation: text("bride_location"),
    groomLocation: text("groom_location"),
    photoId: integer("photo_id").references(() => people.id, { onDelete: "set null" }),
    photoFee: integer("photo_fee").notNull().default(0),
    makeupId: integer("makeup_id").references(() => people.id, { onDelete: "set null" }),
    makeupFee: integer("makeup_fee").notNull().default(0),
    videoId: integer("video_id").references(() => people.id, { onDelete: "set null" }),
    videoFee: integer("video_fee").notNull().default(0),
    /** Đã tạo dòng lương cho buổi này: bấm "Xong" sau này không cộng lương lần nữa */
    payrollSynced: boolean("payroll_synced").notNull().default(false),
    crewConfirmedPhoto: boolean("crew_confirmed_photo").notNull().default(false),
    crewConfirmedMakeup: boolean("crew_confirmed_makeup").notNull().default(false),
    crewConfirmedVideo: boolean("crew_confirmed_video").notNull().default(false),
    /** Giờ thợ bấm "Xác nhận đã nhận lịch" trên link gửi thợ */
    crewConfirmedPhotoAt: timestamp("crew_confirmed_photo_at", { withTimezone: true }),
    crewConfirmedMakeupAt: timestamp("crew_confirmed_makeup_at", { withTimezone: true }),
    crewConfirmedVideoAt: timestamp("crew_confirmed_video_at", { withTimezone: true }),
    /** Mã bí mật trong link gửi thợ */
    shareToken: text("share_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("shoots_contract_idx").on(t.contractId), index("shoots_date_idx").on(t.shootDate)],
);

export const PAYROLL_ROLES = ["photo", "makeup", "video", "retouch", "other"] as const;
export type PayrollRole = (typeof PAYROLL_ROLES)[number];

/** Lương & công nợ nhân sự: mỗi dòng là một khoản công cần trả. */
export const payrolls = pgTable(
  "payrolls",
  {
    id: serial("id").primaryKey(),
    personId: integer("person_id").references(() => people.id, { onDelete: "set null" }),
    role: text("role").$type<PayrollRole>().notNull(),
    shootId: uuid("shoot_id").references(() => shoots.id, { onDelete: "set null" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    amount: integer("amount").notNull(),
    status: text("status").$type<"unpaid" | "paid">().notNull().default("unpaid"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [index("payrolls_status_idx").on(t.status), index("payrolls_shoot_idx").on(t.shootId)],
);

export const PAYMENT_TARGETS = ["client_contract", "partner_contract"] as const;
export type PaymentTarget = (typeof PAYMENT_TARGETS)[number];
export const PAYMENT_METHODS = ["transfer", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Lịch sử thu tiền: dùng chung cho hợp đồng khách và hợp đồng đối tác. */
export const paymentLogs = pgTable(
  "payment_logs",
  {
    id: serial("id").primaryKey(),
    targetType: text("target_type").$type<PaymentTarget>().notNull(),
    targetId: uuid("target_id").notNull(),
    amount: integer("amount").notNull(),
    method: text("method").$type<PaymentMethod>().notNull().default("transfer"),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
    /** Đợt thu tạo ra khi bấm "Đã thanh toán" trên một show đối tác */
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
  },
  (t) => [index("payment_logs_target_idx").on(t.targetType, t.targetId), index("payment_logs_paid_idx").on(t.paidAt)],
);

/** Hợp đồng đối tác (tiệm, studio thuê MTK). Tổng tiền tính từ partner_line_items. */
export const partnerContracts = pgTable("partner_contracts", {
  id: uuid("id").primaryKey().defaultRandom(),
  shopName: text("shop_name").notNull(),
  contactName: text("contact_name"),
  phone: text("phone"),
  collabType: text("collab_type"),
  defaultShootRate: integer("default_shoot_rate").notNull().default(0),
  /** Đơn giá gói Truyền thống / Phóng sự, tự điền khi thêm show cho tiệm */
  rateTraditional: integer("rate_traditional").notNull().default(0),
  rateReportage: integer("rate_reportage").notNull().default(0),
  terms: text("terms"),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const partnerLineItems = pgTable(
  "partner_line_items",
  {
    id: serial("id").primaryKey(),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => partnerContracts.id, { onDelete: "cascade" }),
    itemType: text("item_type").$type<"shoot" | "extra">().notNull(),
    description: text("description").notNull(),
    amount: integer("amount").notNull(),
    workDate: date("work_date", { mode: "string" }),
    /** Show (công việc) tạo ra dòng này */
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("partner_items_partner_idx").on(t.partnerId)],
);

/** Chi phí khác ngoài lương thợ: thuê đồ, xăng xe, in album... */
export const expenses = pgTable(
  "expenses",
  {
    id: serial("id").primaryKey(),
    spentOn: date("spent_on", { mode: "string" }).notNull(),
    category: text("category").notNull(),
    description: text("description"),
    amount: integer("amount").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("expenses_spent_idx").on(t.spentOn)],
);

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type TaskGroup = typeof taskGroups.$inferSelect;
export type Person = typeof people.$inferSelect;
export type Album = typeof albums.$inferSelect;
export type AlbumSelection = typeof albumSelections.$inferSelect;
export type ServicePackage = typeof servicePackages.$inferSelect;
export type Contract = typeof contracts.$inferSelect;
export type Shoot = typeof shoots.$inferSelect;
export type Payroll = typeof payrolls.$inferSelect;
export type PaymentLog = typeof paymentLogs.$inferSelect;
export type PartnerContract = typeof partnerContracts.$inferSelect;
export type PartnerLineItem = typeof partnerLineItems.$inferSelect;
export type Expense = typeof expenses.$inferSelect;

/** Một gói trong bảng giá gửi khách. Giá là chữ để ghi được "Từ 8.000.000 ₫" hoặc "Liên hệ". */
export type PricePackage = {
  name: string;
  price: string;
  items: string[];
  note?: string;
  featured?: boolean;
};

/** Bảng giá gửi khách: Đính hôn, Tiệc báo hỷ, Ngày cưới... Khách xem ở /bang-gia/{slug}. */
export const priceLists = pgTable("price_lists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  intro: text("intro").notNull().default(""),
  packages: jsonb("packages").$type<PricePackage[]>().notNull().default([]),
  notes: text("notes").notNull().default(""),
  published: boolean("published").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type PriceList = typeof priceLists.$inferSelect;
