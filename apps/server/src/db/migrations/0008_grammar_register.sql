ALTER TABLE "grammar_profile_items" ADD COLUMN "register" text DEFAULT 'spoken' NOT NULL;--> statement-breakpoint
ALTER TABLE "grammar_profile_items" ADD COLUMN "spoken_alternative" text;