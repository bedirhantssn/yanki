CREATE TABLE "link_preview" (
	"url" text PRIMARY KEY NOT NULL,
	"data" jsonb,
	"fetched_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_message" ADD COLUMN "thread_id" text;--> statement-breakpoint
ALTER TABLE "room_message" ADD COLUMN "thread_name" text;--> statement-breakpoint
CREATE INDEX "room_message_thread_idx" ON "room_message" USING btree ("thread_id","created_at");