ALTER TABLE "partner_contracts" ADD COLUMN "rate_traditional" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_contracts" ADD COLUMN "rate_reportage" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_line_items" ADD COLUMN "task_id" uuid;--> statement-breakpoint
ALTER TABLE "payrolls" ADD COLUMN "task_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "kind" text DEFAULT 'studio' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "partner_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "package_kind" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "price" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "crew_fee" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "bride_name" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "bride_phone" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "groom_name" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "groom_phone" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "payroll_synced" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_line_items" ADD CONSTRAINT "partner_line_items_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_partner_id_partner_contracts_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner_contracts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "partner_contracts" SET "rate_traditional" = "default_shoot_rate" WHERE "rate_traditional" = 0;