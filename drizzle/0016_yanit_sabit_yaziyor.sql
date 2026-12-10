CREATE TABLE "typing" (
	"room_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "typing_room_id_user_id_pk" PRIMARY KEY("room_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "room_message" ADD COLUMN "reply_to_id" text;--> statement-breakpoint
ALTER TABLE "room_message" ADD COLUMN "pinned_at" timestamp;--> statement-breakpoint
ALTER TABLE "typing" ADD CONSTRAINT "typing_room_id_room_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."room"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "typing" ADD CONSTRAINT "typing_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;