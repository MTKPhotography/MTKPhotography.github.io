CREATE TABLE "price_lists" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"intro" text DEFAULT '' NOT NULL,
	"packages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_lists_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
INSERT INTO "price_lists" ("name","slug","sort_order") VALUES ('Đính hôn','dinh-hon',0),('Tiệc báo hỷ','tiec-bao-hy',1),('Ngày cưới','ngay-cuoi',2),('Hôn phối','hon-phoi',3),('Destination','destination',4);
