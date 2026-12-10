CREATE TABLE "media" (
	"key" text PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"data" text NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "space" ADD COLUMN "icon_image" text;--> statement-breakpoint
ALTER TABLE "space" ADD COLUMN "banner_image" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banner_image" text;