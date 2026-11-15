CREATE TYPE "public"."correction_mode" AS ENUM('repeat', 'show', 'off');--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "correction_mode" "correction_mode" DEFAULT 'repeat' NOT NULL;