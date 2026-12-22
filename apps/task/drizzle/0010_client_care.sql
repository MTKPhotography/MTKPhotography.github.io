CREATE TABLE "care_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_id" uuid NOT NULL,
	"wave" text NOT NULL,
	"result" text NOT NULL,
	"note" text,
	"actor" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "care_logs_client_wave" UNIQUE("client_id","wave")
);
--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "care_opt_out" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "service_packages" ADD COLUMN "care_follow_up" text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "care_logs_created_idx" ON "care_logs" USING btree ("created_at");