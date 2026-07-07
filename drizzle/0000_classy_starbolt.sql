CREATE TABLE "days" (
	"day" date PRIMARY KEY NOT NULL,
	"fulfillment" smallint,
	"fulfillment_updated_at" timestamp with time zone,
	"note" text DEFAULT '' NOT NULL,
	"note_updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "memos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"storage_key" text NOT NULL,
	"url" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"duration_seconds" real,
	"transcript" text,
	"transcript_status" text DEFAULT 'pending' NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tracker_values" (
	"day" date NOT NULL,
	"tracker_id" uuid NOT NULL,
	"value" real,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "tracker_values_day_tracker_id_pk" PRIMARY KEY("day","tracker_id")
);
--> statement-breakpoint
CREATE TABLE "trackers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"position" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tracker_values" ADD CONSTRAINT "tracker_values_tracker_id_trackers_id_fk" FOREIGN KEY ("tracker_id") REFERENCES "public"."trackers"("id") ON DELETE no action ON UPDATE no action;