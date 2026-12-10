CREATE TABLE "room_peer" (
	"id" text PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"identity" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"kicked" boolean DEFAULT false NOT NULL,
	"last_seen" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_signal" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"from_peer" text NOT NULL,
	"to_peer" text,
	"kind" text NOT NULL,
	"data" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_peer" ADD CONSTRAINT "room_peer_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_signal" ADD CONSTRAINT "room_signal_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_peer_room_idx" ON "room_peer" USING btree ("room_id","last_seen");--> statement-breakpoint
CREATE INDEX "room_signal_room_idx" ON "room_signal" USING btree ("room_id","id");