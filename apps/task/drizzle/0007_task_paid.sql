ALTER TABLE "payment_logs" ADD COLUMN "task_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "bride_address" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "groom_address" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment_logs" ADD CONSTRAINT "payment_logs_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;