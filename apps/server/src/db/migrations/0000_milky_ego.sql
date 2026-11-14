CREATE TYPE "public"."level" AS ENUM('B1', 'B2');--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"level" "level" DEFAULT 'B1' NOT NULL,
	"cohost_style" text DEFAULT 'Friendly, curious and encouraging.' NOT NULL,
	"hint_silence_ms" integer DEFAULT 3000 NOT NULL,
	"max_l3_hints" integer DEFAULT 5 NOT NULL,
	"practice_days" integer[] DEFAULT '{1,2,3,4}'::integer[] NOT NULL,
	"vlog_day" integer DEFAULT 5 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1),
	CONSTRAINT "settings_vlog_day_range" CHECK ("settings"."vlog_day" between 1 and 7)
);
