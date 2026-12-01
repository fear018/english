ALTER TABLE "grammar_item_usages" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "grammar_targets" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "hints" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "learner_profile" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recordings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "review_items" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "review_logs" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_analyses" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_materials" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_metrics" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "target_usages" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "unit_progress" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "utterances" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vlog_outlines" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "vocab_targets" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "grammar_item_usages" CASCADE;--> statement-breakpoint
DROP TABLE "grammar_targets" CASCADE;--> statement-breakpoint
DROP TABLE "hints" CASCADE;--> statement-breakpoint
DROP TABLE "learner_profile" CASCADE;--> statement-breakpoint
DROP TABLE "recordings" CASCADE;--> statement-breakpoint
DROP TABLE "review_items" CASCADE;--> statement-breakpoint
DROP TABLE "review_logs" CASCADE;--> statement-breakpoint
DROP TABLE "session_analyses" CASCADE;--> statement-breakpoint
DROP TABLE "session_materials" CASCADE;--> statement-breakpoint
DROP TABLE "session_metrics" CASCADE;--> statement-breakpoint
DROP TABLE "sessions" CASCADE;--> statement-breakpoint
DROP TABLE "settings" CASCADE;--> statement-breakpoint
DROP TABLE "target_usages" CASCADE;--> statement-breakpoint
DROP TABLE "unit_progress" CASCADE;--> statement-breakpoint
DROP TABLE "utterances" CASCADE;--> statement-breakpoint
DROP TABLE "vlog_outlines" CASCADE;--> statement-breakpoint
DROP TABLE "vocab_targets" CASCADE;--> statement-breakpoint
ALTER TABLE "llm_calls" DROP CONSTRAINT IF EXISTS "llm_calls_session_id_sessions_id_fk";
--> statement-breakpoint
DROP INDEX IF EXISTS "llm_calls_session_id_idx";--> statement-breakpoint
ALTER TABLE "llm_calls" DROP COLUMN "session_id";--> statement-breakpoint
ALTER TABLE "units" DROP COLUMN "vlog_theme";--> statement-breakpoint
ALTER TABLE "units" DROP COLUMN "conversation_topics";--> statement-breakpoint
ALTER TABLE "units" DROP COLUMN "warmup_prompts";--> statement-breakpoint
ALTER TABLE "units" DROP COLUMN "cue_cards";--> statement-breakpoint
ALTER TABLE "units" DROP COLUMN "discussion_questions";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."analysis_status";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."correction_mode";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."hint_status";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."hint_trigger";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."recording_status";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."review_grade";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."review_item_type";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."session_mode";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."session_status";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."speaker";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."target_type";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."unit_status";