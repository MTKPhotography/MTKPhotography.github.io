CREATE TABLE "album_selections" (
	"id" serial PRIMARY KEY NOT NULL,
	"album_id" uuid NOT NULL,
	"files" jsonb NOT NULL,
	"note" text,
	"task_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "albums" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"drive_folder_id" text NOT NULL,
	"customer_name" text,
	"phone" text,
	"keep_days" integer DEFAULT 60 NOT NULL,
	"max_select" integer,
	"allow_select" boolean DEFAULT true NOT NULL,
	"allow_download" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "albums_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "album_selections" ADD CONSTRAINT "album_selections_album_id_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_selections" ADD CONSTRAINT "album_selections_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_selections_album_idx" ON "album_selections" USING btree ("album_id");