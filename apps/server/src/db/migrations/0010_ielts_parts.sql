ALTER TABLE "session_analyses" ADD COLUMN "criteria" jsonb;--> statement-breakpoint
ALTER TABLE "session_metrics" ADD COLUMN "monologue_words" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_metrics" ADD COLUMN "monologue_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_metrics" ADD COLUMN "estimated_band" real;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "cue_cards" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "discussion_questions" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "utterances" ADD COLUMN "phase" text;