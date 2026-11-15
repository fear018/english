CREATE TABLE "stories" (
	"id" text PRIMARY KEY NOT NULL,
	"order" integer NOT NULL,
	"title" text NOT NULL,
	"level" text NOT NULL,
	"unit_id" text NOT NULL,
	"summary" text NOT NULL,
	"paragraphs" jsonb NOT NULL,
	"glossary" jsonb NOT NULL,
	"retell_points" jsonb NOT NULL,
	"questions" jsonb NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "translations" (
	"id" serial PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"context" text NOT NULL,
	"lemma" text NOT NULL,
	"meaning" text NOT NULL,
	"ru" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "story_id" text;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stories_order_idx" ON "stories" USING btree ("order");--> statement-breakpoint
CREATE UNIQUE INDEX "translations_text_context_uq" ON "translations" USING btree ("text","context");--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE no action ON UPDATE no action;