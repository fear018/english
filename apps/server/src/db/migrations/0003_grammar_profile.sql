CREATE TABLE "grammar_item_usages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"item_code" text NOT NULL,
	"correct" boolean NOT NULL,
	"excerpt" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grammar_profile_items" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"level" "cefr_level" NOT NULL,
	"level_source" text NOT NULL,
	"sort" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "grammar_item_usages" ADD CONSTRAINT "grammar_item_usages_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grammar_item_usages" ADD CONSTRAINT "grammar_item_usages_item_code_grammar_profile_items_code_fk" FOREIGN KEY ("item_code") REFERENCES "public"."grammar_profile_items"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grammar_item_usages_session_id_idx" ON "grammar_item_usages" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "grammar_item_usages_item_idx" ON "grammar_item_usages" USING btree ("item_code");--> statement-breakpoint
CREATE INDEX "grammar_profile_items_level_idx" ON "grammar_profile_items" USING btree ("level");