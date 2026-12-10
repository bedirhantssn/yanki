DROP TABLE "join_request" CASCADE;--> statement-breakpoint
DROP TABLE "room_visit" CASCADE;--> statement-breakpoint
ALTER TABLE "room" DROP COLUMN "locked";--> statement-breakpoint
DROP TYPE "public"."join_request_status";