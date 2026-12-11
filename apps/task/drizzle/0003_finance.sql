CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"client_name" text NOT NULL,
	"phone" text,
	"package_id" integer,
	"package_name" text NOT NULL,
	"location_mode" text DEFAULT 'single' NOT NULL,
	"total_amount" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"status" text DEFAULT 'active' NOT NULL,
	"source_task_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contracts_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" serial PRIMARY KEY NOT NULL,
	"spent_on" date NOT NULL,
	"category" text NOT NULL,
	"description" text,
	"amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_name" text NOT NULL,
	"contact_name" text,
	"phone" text,
	"collab_type" text,
	"default_shoot_rate" integer DEFAULT 0 NOT NULL,
	"terms" text,
	"notes" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_line_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"partner_id" uuid NOT NULL,
	"item_type" text NOT NULL,
	"description" text NOT NULL,
	"amount" integer NOT NULL,
	"work_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"method" text DEFAULT 'transfer' NOT NULL,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "payrolls" (
	"id" serial PRIMARY KEY NOT NULL,
	"person_id" integer,
	"role" text NOT NULL,
	"shoot_id" uuid,
	"description" text NOT NULL,
	"amount" integer NOT NULL,
	"status" text DEFAULT 'unpaid' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "service_packages" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"default_price" integer DEFAULT 0 NOT NULL,
	"location_mode" text DEFAULT 'single' NOT NULL,
	"default_location" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shoots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"task_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"label" text,
	"location_mode" text DEFAULT 'single' NOT NULL,
	"shoot_date" date,
	"shoot_time" text,
	"duration_minutes" integer,
	"location" text,
	"bride_location" text,
	"groom_location" text,
	"photo_id" integer,
	"photo_fee" integer DEFAULT 0 NOT NULL,
	"makeup_id" integer,
	"makeup_fee" integer DEFAULT 0 NOT NULL,
	"video_id" integer,
	"video_fee" integer DEFAULT 0 NOT NULL,
	"payroll_synced" boolean DEFAULT false NOT NULL,
	"crew_confirmed_photo" boolean DEFAULT false NOT NULL,
	"crew_confirmed_makeup" boolean DEFAULT false NOT NULL,
	"crew_confirmed_video" boolean DEFAULT false NOT NULL,
	"share_token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_package_id_service_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."service_packages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_source_task_id_tasks_id_fk" FOREIGN KEY ("source_task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_line_items" ADD CONSTRAINT "partner_line_items_partner_id_partner_contracts_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_shoot_id_shoots_id_fk" FOREIGN KEY ("shoot_id") REFERENCES "public"."shoots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shoots" ADD CONSTRAINT "shoots_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shoots" ADD CONSTRAINT "shoots_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shoots" ADD CONSTRAINT "shoots_photo_id_people_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shoots" ADD CONSTRAINT "shoots_makeup_id_people_id_fk" FOREIGN KEY ("makeup_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shoots" ADD CONSTRAINT "shoots_video_id_people_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contracts_created_idx" ON "contracts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "expenses_spent_idx" ON "expenses" USING btree ("spent_on");--> statement-breakpoint
CREATE INDEX "partner_items_partner_idx" ON "partner_line_items" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "payment_logs_target_idx" ON "payment_logs" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "payment_logs_paid_idx" ON "payment_logs" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "payrolls_status_idx" ON "payrolls" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payrolls_shoot_idx" ON "payrolls" USING btree ("shoot_id");--> statement-breakpoint
CREATE INDEX "shoots_contract_idx" ON "shoots" USING btree ("contract_id");--> statement-breakpoint
CREATE INDEX "shoots_date_idx" ON "shoots" USING btree ("shoot_date");--> statement-breakpoint
INSERT INTO "service_packages" ("name", "location_mode", "sort_order") VALUES
  ('Phóng sự cưới', 'bride_groom', 0),
  ('Chụp + quay phim ngày cưới', 'bride_groom', 1),
  ('Quay phim cưới', 'bride_groom', 2),
  ('Pre-wedding Ngoại cảnh', 'single', 3),
  ('Pre-wedding Studio', 'single', 4),
  ('Lễ ăn hỏi / Đính hôn', 'single', 5),
  ('Gia đình / Baby', 'single', 6);--> statement-breakpoint
UPDATE "tasks" SET "title" = replace("title", 'Gọi lại khách đặt lịch:', 'Tư vấn khách:'), "updated_at" = now() WHERE "title" LIKE 'Gọi lại khách đặt lịch:%';
