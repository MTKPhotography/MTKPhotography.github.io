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
  type AnyPgColumn,
  unique,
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

export const ACCESS_ROLES = ["owner", "admin", "photographer"] as const;
export type AccessRole = (typeof ACCESS_ROLES)[number];

/** Thành viên / người phụ trách. Có email thì đăng nhập MTK Manager bằng Google được. */
export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role"),
  phone: text("phone"),
  active: boolean("active").notNull().default(true),
  /** Email Google để đăng nhập MTK Manager (để trống = không đăng nhập) */
  email: text("email").unique(),
  /** owner = Chủ, admin = Quản trị, photographer = chỉ thấy lịch của mình */
  accessRole: text("access_role").$type<AccessRole>().notNull().default("photographer"),
  /** true = thành viên nội bộ, false = người ngoài studio */
  internal: boolean("internal").notNull().default(true),
  color: text("color"),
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
    /** Lịch chụp (bản mới) mà buổi này thuộc về */
    bookingId: uuid("booking_id").references((): AnyPgColumn => bookings.id, { onDelete: "cascade" }),
    gcalEventId: text("gcal_event_id").unique(),
    gcalSyncedAt: timestamp("gcal_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tasks_due_idx").on(t.dueDate), index("tasks_status_idx").on(t.status), index("tasks_booking_idx").on(t.bookingId)],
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

export const ALBUM_STAGES = ["not_started", "selecting", "editing", "reviewing", "done"] as const;
export type AlbumStage = (typeof ALBUM_STAGES)[number];

export const ALBUM_CATEGORIES = ["cuoi", "prewedding", "gia-dinh", "chan-dung", "su-kien", "khac"] as const;
export type AlbumCategory = (typeof ALBUM_CATEGORIES)[number];

/**
 * Album giao ảnh cho khách: ảnh nằm trong một thư mục Google Drive chia sẻ công khai.
 * Khách mở mtkphotography.io.vn/xem-anh/<code>/ (hoặc link cũ /xem-anh/?k=<code>) để xem, tải và chọn ảnh.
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
  clientId: uuid("client_id").references((): AnyPgColumn => clients.id, { onDelete: "set null" }),
  bookingId: uuid("booking_id").references((): AnyPgColumn => bookings.id, { onDelete: "set null" }),
  /** Bước: Chưa bắt đầu → Khách chọn → Studio sửa → Khách duyệt → Hoàn tất */
  stage: text("stage").$type<AlbumStage>().notNull().default("not_started"),
  /** Mã PIN khách nhập trước khi xem (không bắt buộc) */
  pin: text("pin"),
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
  description: text("description"),
  durationMinutes: integer("duration_minutes").notNull().default(60),
  /** Khách chia gói thành nhiều buổi được (2–6 buổi) */
  splittable: boolean("splittable").notNull().default(false),
  /** Hiện trên form đặt lịch của website */
  showOnBooking: boolean("show_on_booking").notNull().default(false),
  /** Khách chọn giờ chụp; tắt thì khách gửi yêu cầu không kèm giờ */
  customerPicksTime: boolean("customer_picks_time").notNull().default(true),
  minNoticeDays: integer("min_notice_days").notNull().default(1),
  maxAdvanceDays: integer("max_advance_days").notNull().default(365),
  addOnIds: jsonb("add_on_ids").$type<number[]>().notNull().default([]),
  /** Chăm sóc lại sau cưới: auto = tự nhận theo tên gói, yes/no = bạn chọn */
  careFollowUp: text("care_follow_up").$type<"auto" | "yes" | "no">().notNull().default("auto"),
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
    bookingId: uuid("booking_id").references((): AnyPgColumn => bookings.id, { onDelete: "set null" }),
    /** Tháng tính lương YYYY-MM (trống = theo ngày tạo) */
    month: text("month"),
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

/** Một khối trong bảng giá dạng trang: gói chụp, danh sách phí, hoặc một ghi chú. Mọi ô là chữ, để trống thì khách không thấy. */
export type SheetBlock = {
  name: string;
  price: string;
  /** Dòng nhỏ dưới tên gói ("TỐI ĐA 5 GIỜ, 1 SỰ KIỆN"), hoặc nhãn trên danh sách phí ("CÁC TÙY CHỌN") */
  sub: string;
  /** Nhãn dưới giá, vd "Được chọn nhiều" */
  tag: string;
  items: string[];
};
export type SheetSection = {
  /** packages: các gói; fees: danh sách phí chia 2 cột (chỉ dùng khối đầu); terms: các ghi chú nhỏ */
  kind: "packages" | "fees" | "terms";
  title: string;
  note: string;
  blocks: SheetBlock[];
};
/** Bảng giá dạng trang (nền giấy, nhiều phần). Bảng giá kiểu cũ không có cột này. */
export type PriceSheet = { brand: string; heading: string; sections: SheetSection[] };

/** Bảng giá gửi khách: Đính hôn, Tiệc báo hỷ, Ngày cưới... Khách xem ở /bang-gia/{slug}. */
export const priceLists = pgTable("price_lists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  intro: text("intro").notNull().default(""),
  packages: jsonb("packages").$type<PricePackage[]>().notNull().default([]),
  /** Có giá trị = bảng giá dạng trang; trống = kiểu cũ, dùng packages và notes. */
  sheet: jsonb("sheet").$type<PriceSheet>(),
  notes: text("notes").notNull().default(""),
  published: boolean("published").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type PriceList = typeof priceLists.$inferSelect;

// =====================================================================
// Bản cập nhật mới (v2): Khách hàng, Lịch chụp, Kanban, Tài chính, Kho đồ...
// =====================================================================

/** Khách hàng: một nhóm 1–10 người liên hệ (vd. một cặp đôi, một tiệm đối tác). */
export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    status: text("status").$type<"active" | "archived">().notNull().default("active"),
    notes: text("notes"),
    /** Không nhắc chăm sóc lại khách này */
    careOptOut: boolean("care_opt_out").notNull().default(false),
    /** Khoá chống nhân đôi khi chuyển dữ liệu cũ, vd. "contract:<id>" */
    legacyKey: text("legacy_key").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("clients_created_idx").on(t.createdAt)],
);

export const clientContacts = pgTable(
  "client_contacts",
  {
    id: serial("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    isPrimary: boolean("is_primary").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("client_contacts_client_idx").on(t.clientId), index("client_contacts_phone_idx").on(t.phone)],
);

/** Cột Kanban. is_delivered = cột "Đã giao": thả vào thì tính đủ tiền vào Đã thu. */
export const milestones = pgTable("milestones", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isDelivered: boolean("is_delivered").notNull().default(false),
});

export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
});

export const teamMembers = pgTable(
  "team_members",
  {
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
  },
  (t) => [index("team_members_team_idx").on(t.teamId)],
);

/** Lịch chụp: một show của khách, có 1 hoặc nhiều buổi (buổi = dòng trong tasks). */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Mã 8 ký tự, vd. UFFM9EM4 */
    code: text("code").notNull().unique(),
    title: text("title").notNull(),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    milestoneId: integer("milestone_id").references(() => milestones.id, { onDelete: "set null" }),
    /** Vị trí trong cột Kanban */
    boardOrder: integer("board_order").notNull().default(0),
    packageId: integer("package_id").references(() => servicePackages.id, { onDelete: "set null" }),
    packageName: text("package_name"),
    /** Giá buổi chụp (đồng), chưa gồm dịch vụ thêm */
    price: integer("price").notNull().default(0),
    currency: text("currency").notNull().default("VND"),
    assigneeId: integer("assignee_id").references(() => people.id, { onDelete: "set null" }),
    teamId: integer("team_id").references(() => teams.id, { onDelete: "set null" }),
    /** Lương buổi chụp cho người phụ trách (đồng) */
    crewFee: integer("crew_fee").notNull().default(0),
    notes: text("notes"),
    /** studio = khách của tiệm, partner = show tiệm đối tác thuê */
    kind: text("kind").$type<TaskKind>().notNull().default("studio"),
    /** Điều khoản riêng in trong hợp đồng (Điều 6) */
    contractTerms: text("contract_terms"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    legacyKey: text("legacy_key").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bookings_client_idx").on(t.clientId), index("bookings_milestone_idx").on(t.milestoneId)],
);

/** Dịch vụ thêm: thêm thợ phụ, thêm giờ, album in... */
export const addOns = pgTable("add_ons", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  price: integer("price").notNull().default(0),
  /** Chi phí studio bỏ ra cho mỗi đơn vị */
  cost: integer("cost").notNull().default(0),
  maxQty: integer("max_qty").notNull().default(1),
  extraMinutes: integer("extra_minutes").notNull().default(0),
  unit: text("unit").notNull().default("lần"),
  itemId: integer("item_id").references((): AnyPgColumn => items.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const bookingAddOns = pgTable(
  "booking_add_ons",
  {
    id: serial("id").primaryKey(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    addOnId: integer("add_on_id").references(() => addOns.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    qty: integer("qty").notNull().default(1),
    price: integer("price").notNull().default(0),
    cost: integer("cost").notNull().default(0),
  },
  (t) => [index("booking_add_ons_booking_idx").on(t.bookingId)],
);

export const TX_SOURCES = ["booking", "rental", "expense", "payroll", "addon", "deposit_hold", "other"] as const;
export type TxSource = (typeof TX_SOURCES)[number];

/**
 * Giao dịch tiền: in = tiền vào (Đã thu), out = tiền ra (chi phí, lương, dịch vụ thêm).
 * Không sửa/xoá khoản của tháng đã khoá sổ: ghi khoản đảo (reversal_of) vào hôm nay.
 */
export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    direction: text("direction").$type<"in" | "out">().notNull(),
    source: text("source").$type<TxSource>().notNull(),
    amount: integer("amount").notNull(),
    /** Ngày ghi nhận YYYY-MM-DD (giờ Việt Nam) */
    occurredOn: date("occurred_on", { mode: "string" }).notNull(),
    method: text("method").$type<PaymentMethod>().notNull().default("transfer"),
    /** deposit = tiền cọc, full = thanh toán, delivered = tự ghi khi kéo sang Đã giao */
    kind: text("kind").$type<"deposit" | "payment" | "delivered" | "expense" | "salary" | "reversal">().notNull().default("payment"),
    category: text("category"),
    note: text("note"),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    rentalId: integer("rental_id").references((): AnyPgColumn => rentals.id, { onDelete: "set null" }),
    payrollId: integer("payroll_id").references(() => payrolls.id, { onDelete: "set null" }),
    reversalOf: integer("reversal_of").references((): AnyPgColumn => transactions.id, { onDelete: "set null" }),
    /** Đã bị đảo bởi một khoản khác (không tính hai lần) */
    reversed: boolean("reversed").notNull().default(false),
    legacyKey: text("legacy_key").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("tx_occurred_idx").on(t.occurredOn),
    index("tx_booking_idx").on(t.bookingId),
    index("tx_client_idx").on(t.clientId),
  ],
);

/** Hoá đơn: tự lập khi ghi nhận cọc / thanh toán. */
export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    /** Số hoá đơn, vd. HD-2612-0012 */
    number: text("number").notNull().unique(),
    transactionId: integer("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    rentalId: integer("rental_id").references((): AnyPgColumn => rentals.id, { onDelete: "set null" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    /** Số tiền khách trả (đã gồm VAT nếu có) */
    amount: integer("amount").notNull(),
    vatRate: integer("vat_rate").notNull().default(0),
    vatAmount: integer("vat_amount").notNull().default(0),
    kind: text("kind").$type<"deposit" | "payment">().notNull().default("payment"),
    status: text("status").$type<"issued" | "void">().notNull().default("issued"),
    issuedOn: date("issued_on", { mode: "string" }).notNull(),
    legacyKey: text("legacy_key").unique(),
  },
  (t) => [index("invoices_booking_idx").on(t.bookingId)],
);

/** Mức lương áp dụng từ một tháng: lương cứng + tiền công mỗi buổi + hoa hồng (%). */
export const salaryRules = pgTable(
  "salary_rules",
  {
    id: serial("id").primaryKey(),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    /** YYYY-MM */
    effectiveFrom: text("effective_from").notNull(),
    baseMonthly: integer("base_monthly").notNull().default(0),
    perShoot: integer("per_shoot").notNull().default(0),
    commissionPct: integer("commission_pct").notNull().default(0),
  },
  (t) => [index("salary_rules_person_idx").on(t.personId)],
);

/** Giờ làm hằng tuần: weekday 1 = T2 ... 7 = CN. */
export const availability = pgTable(
  "availability",
  {
    id: serial("id").primaryKey(),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    start: text("start").notNull().default("09:00"),
    end: text("end").notNull().default("17:00"),
  },
  (t) => [index("availability_person_idx").on(t.personId)],
);

export const timeOff = pgTable("time_off", {
  id: serial("id").primaryKey(),
  personId: integer("person_id")
    .notNull()
    .references(() => people.id, { onDelete: "cascade" }),
  fromDate: date("from_date", { mode: "string" }).notNull(),
  toDate: date("to_date", { mode: "string" }).notNull(),
  note: text("note"),
});

/** Yêu cầu đặt lịch khách gửi từ website. Chấp nhận = tạo khách + lịch chụp. */
export const bookingRequests = pgTable(
  "booking_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    packageId: integer("package_id").references(() => servicePackages.id, { onDelete: "set null" }),
    packageName: text("package_name"),
    wantedDate: date("wanted_date", { mode: "string" }),
    wantedTime: text("wanted_time"),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    message: text("message"),
    addOns: jsonb("add_ons").$type<{ id: number; name: string; qty: number }[]>().notNull().default([]),
    status: text("status").$type<"pending" | "accepted" | "declined">().notNull().default("pending"),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    legacyKey: text("legacy_key").unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("booking_requests_status_idx").on(t.status)],
);

/** Việc cần làm lặt vặt (không phải buổi chụp). */
export const todos = pgTable("todos", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  note: text("note"),
  dueDate: date("due_date", { mode: "string" }),
  personId: integer("person_id").references(() => people.id, { onDelete: "set null" }),
  bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
  doneAt: timestamp("done_at", { withTimezone: true }),
  legacyKey: text("legacy_key").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------- Kho đồ ----------------

export const ITEM_TYPES = ["costume", "accessory", "prop", "equipment", "other"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const items = pgTable("items", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code"),
  type: text("type").$type<ItemType>().notNull().default("costume"),
  description: text("description"),
  quantity: integer("quantity").notNull().default(1),
  rentable: boolean("rentable").notNull().default(false),
  rentPrice: integer("rent_price").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Ảnh món đồ: ảnh đã nén nhỏ (webp, base64) lưu thẳng trong CSDL. */
export const itemPhotos = pgTable(
  "item_photos",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    mime: text("mime").notNull().default("image/webp"),
    data: text("data").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("item_photos_item_idx").on(t.itemId)],
);

export const RENTAL_STATUSES = ["booked", "out", "returned", "cancelled"] as const;
export type RentalStatus = (typeof RENTAL_STATUSES)[number];

export const rentals = pgTable("rentals", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
  pickupAt: timestamp("pickup_at", { withTimezone: true }).notNull(),
  returnAt: timestamp("return_at", { withTimezone: true }).notNull(),
  note: text("note"),
  status: text("status").$type<RentalStatus>().notNull().default("booked"),
  /** Tiền thuê (đồng) */
  price: integer("price").notNull().default(0),
  /** Tiền cọc giữ đồ */
  deposit: integer("deposit").notNull().default(0),
  depositReturnedAt: timestamp("deposit_returned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rentalItems = pgTable(
  "rental_items",
  {
    id: serial("id").primaryKey(),
    rentalId: integer("rental_id")
      .notNull()
      .references(() => rentals.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull().default(1),
  },
  (t) => [index("rental_items_rental_idx").on(t.rentalId)],
);

// ---------------- Chăm sóc lại khách cũ ----------------

/** Mỗi lần liên hệ / bỏ qua một đợt chăm sóc (6m:<lịch>, 12m:<lịch>, tet-2027). */
export const careLogs = pgTable(
  "care_logs",
  {
    id: serial("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    wave: text("wave").notNull(),
    result: text("result").$type<"contacted" | "skipped">().notNull(),
    note: text("note"),
    actor: text("actor"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("care_logs_client_wave").on(t.clientId, t.wave), index("care_logs_created_idx").on(t.createdAt)],
);

// ---------------- Thông báo & nhật ký ----------------

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    /** Người nhận; trống = Chủ và Quản trị */
    personId: integer("person_id").references(() => people.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_created_idx").on(t.createdAt)],
);

export const activityLog = pgTable(
  "activity_log",
  {
    id: serial("id").primaryKey(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    detail: text("detail"),
    href: text("href"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_created_idx").on(t.createdAt)],
);

export type Client = typeof clients.$inferSelect;
export type ClientContact = typeof clientContacts.$inferSelect;
export type Milestone = typeof milestones.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type AddOn = typeof addOns.$inferSelect;
export type BookingRequest = typeof bookingRequests.$inferSelect;
export type Todo = typeof todos.$inferSelect;
export type Item = typeof items.$inferSelect;
export type Rental = typeof rentals.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type SalaryRule = typeof salaryRules.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
