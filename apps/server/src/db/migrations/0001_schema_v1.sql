CREATE TYPE "public"."analysis_status" AS ENUM('pending', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."cefr_level" AS ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2');--> statement-breakpoint
CREATE TYPE "public"."hint_status" AS ENUM('active', 'used', 'partial', 'ignored');--> statement-breakpoint
CREATE TYPE "public"."hint_trigger" AS ENUM('silence', 'manual');--> statement-breakpoint
CREATE TYPE "public"."recording_status" AS ENUM('recording', 'complete');--> statement-breakpoint
CREATE TYPE "public"."review_grade" AS ENUM('again', 'hard', 'good', 'easy');--> statement-breakpoint
CREATE TYPE "public"."review_item_type" AS ENUM('word', 'correction');--> statement-breakpoint
CREATE TYPE "public"."session_mode" AS ENUM('practice', 'vlog_prep', 'vlog_record');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('active', 'ended');--> statement-breakpoint
CREATE TYPE "public"."speaker" AS ENUM('user', 'ai');--> statement-breakpoint
CREATE TYPE "public"."target_type" AS ENUM('grammar', 'vocab');--> statement-breakpoint
CREATE TYPE "public"."unit_status" AS ENUM('locked', 'active', 'completed');--> statement-breakpoint
CREATE TABLE "grammar_targets" (
	"id" text PRIMARY KEY NOT NULL,
	"unit_id" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"reference" text NOT NULL,
	"description" text NOT NULL,
	"examples" jsonb NOT NULL,
	"detection_hint" text NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "hints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"turn_index" integer NOT NULL,
	"level" smallint NOT NULL,
	"text" text NOT NULL,
	"target_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trigger" "hint_trigger" NOT NULL,
	"status" "hint_status" DEFAULT 'active' NOT NULL,
	"utterance_id" uuid,
	"shown_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "hints_level_range" CHECK ("hints"."level" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "learner_profile" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"recurring_errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_profile_single_row" CHECK ("learner_profile"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "llm_calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"purpose" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"latency_ms" integer NOT NULL,
	"success" boolean DEFAULT true NOT NULL,
	"error_message" text,
	"session_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recordings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"file_path" text NOT NULL,
	"mime" text NOT NULL,
	"status" "recording_status" DEFAULT 'recording' NOT NULL,
	"duration_ms" integer,
	"size_bytes" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "review_item_type" NOT NULL,
	"front" text NOT NULL,
	"back" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"source_session_id" uuid,
	"ease" real DEFAULT 2.5 NOT NULL,
	"interval_days" real DEFAULT 0 NOT NULL,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"review_item_id" uuid NOT NULL,
	"grade" "review_grade" NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_analyses" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"status" "analysis_status" DEFAULT 'pending' NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rewrites" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"new_vocab" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cleaned_transcript" text,
	"model" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_metrics" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"speaking_ms" integer NOT NULL,
	"words" integer NOT NULL,
	"wpm" real NOT NULL,
	"unique_lemmas" integer NOT NULL,
	"errors_per_100" real NOT NULL,
	"l3_share" real NOT NULL,
	"target_accuracy" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mode" "session_mode" NOT NULL,
	"unit_id" text NOT NULL,
	"status" "session_status" DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"rolling_summary" text,
	"summarized_through_turn" integer DEFAULT -1 NOT NULL,
	"effective_max_l3" integer,
	"l3_manual_only" boolean DEFAULT false NOT NULL,
	"prep_session_id" uuid
);
--> statement-breakpoint
CREATE TABLE "target_usages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"utterance_id" uuid NOT NULL,
	"target_type" "target_type" NOT NULL,
	"target_id" text NOT NULL,
	"correct" boolean NOT NULL,
	"excerpt" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unit_progress" (
	"unit_id" text PRIMARY KEY NOT NULL,
	"status" "unit_status" DEFAULT 'locked' NOT NULL,
	"practice_sessions" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" text PRIMARY KEY NOT NULL,
	"order" integer NOT NULL,
	"title" text NOT NULL,
	"level" "level" NOT NULL,
	"vlog_theme" text NOT NULL,
	"conversation_topics" jsonb NOT NULL,
	"warmup_prompts" jsonb NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "utterances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"speaker" "speaker" NOT NULL,
	"turn_index" integer NOT NULL,
	"text" text NOT NULL,
	"start_ms" integer,
	"end_ms" integer,
	"words" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vlog_outlines" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"opening" text NOT NULL,
	"points" jsonb NOT NULL,
	"closing" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vocab_levels" (
	"id" serial PRIMARY KEY NOT NULL,
	"word" text NOT NULL,
	"pos" text DEFAULT '' NOT NULL,
	"level" "cefr_level" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vocab_targets" (
	"id" text PRIMARY KEY NOT NULL,
	"unit_id" text NOT NULL,
	"lemma" text NOT NULL,
	"pos" text NOT NULL,
	"example" text NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "grammar_targets" ADD CONSTRAINT "grammar_targets_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hints" ADD CONSTRAINT "hints_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hints" ADD CONSTRAINT "hints_utterance_id_utterances_id_fk" FOREIGN KEY ("utterance_id") REFERENCES "public"."utterances"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "llm_calls" ADD CONSTRAINT "llm_calls_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recordings" ADD CONSTRAINT "recordings_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_items" ADD CONSTRAINT "review_items_source_session_id_sessions_id_fk" FOREIGN KEY ("source_session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_logs" ADD CONSTRAINT "review_logs_review_item_id_review_items_id_fk" FOREIGN KEY ("review_item_id") REFERENCES "public"."review_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_analyses" ADD CONSTRAINT "session_analyses_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_metrics" ADD CONSTRAINT "session_metrics_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_prep_session_id_sessions_id_fk" FOREIGN KEY ("prep_session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "target_usages" ADD CONSTRAINT "target_usages_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "target_usages" ADD CONSTRAINT "target_usages_utterance_id_utterances_id_fk" FOREIGN KEY ("utterance_id") REFERENCES "public"."utterances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_progress" ADD CONSTRAINT "unit_progress_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utterances" ADD CONSTRAINT "utterances_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vlog_outlines" ADD CONSTRAINT "vlog_outlines_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocab_targets" ADD CONSTRAINT "vocab_targets_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grammar_targets_unit_id_idx" ON "grammar_targets" USING btree ("unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grammar_targets_unit_key_uq" ON "grammar_targets" USING btree ("unit_id","key");--> statement-breakpoint
CREATE INDEX "hints_session_id_idx" ON "hints" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "llm_calls_session_id_idx" ON "llm_calls" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "llm_calls_created_at_idx" ON "llm_calls" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "recordings_session_id_idx" ON "recordings" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "review_items_due_at_idx" ON "review_items" USING btree ("due_at");--> statement-breakpoint
CREATE INDEX "review_items_source_session_id_idx" ON "review_items" USING btree ("source_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "review_items_type_dedupe_uq" ON "review_items" USING btree ("type","dedupe_key");--> statement-breakpoint
CREATE INDEX "review_logs_item_idx" ON "review_logs" USING btree ("review_item_id");--> statement-breakpoint
CREATE INDEX "review_logs_reviewed_at_idx" ON "review_logs" USING btree ("reviewed_at");--> statement-breakpoint
CREATE INDEX "sessions_unit_id_idx" ON "sessions" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "sessions_started_at_idx" ON "sessions" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "target_usages_session_id_idx" ON "target_usages" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "target_usages_target_id_idx" ON "target_usages" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX "units_order_idx" ON "units" USING btree ("order");--> statement-breakpoint
CREATE INDEX "utterances_session_id_idx" ON "utterances" USING btree ("session_id","turn_index");--> statement-breakpoint
CREATE UNIQUE INDEX "vocab_levels_word_pos_uq" ON "vocab_levels" USING btree ("word","pos");--> statement-breakpoint
CREATE INDEX "vocab_targets_unit_id_idx" ON "vocab_targets" USING btree ("unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "vocab_targets_unit_lemma_pos_uq" ON "vocab_targets" USING btree ("unit_id","lemma","pos");