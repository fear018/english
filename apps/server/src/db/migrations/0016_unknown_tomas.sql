ALTER TABLE "story_grammar" ADD COLUMN "match" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "story_words" ADD COLUMN "token" text DEFAULT '' NOT NULL;