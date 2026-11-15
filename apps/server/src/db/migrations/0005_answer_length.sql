ALTER TABLE "session_metrics" ADD COLUMN "avg_answer_words" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_metrics" ADD COLUMN "longest_answer_words" integer DEFAULT 0 NOT NULL;