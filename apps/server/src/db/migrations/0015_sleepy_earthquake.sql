CREATE TABLE "story_grammar" (
	"story_id" text NOT NULL,
	"item_code" text NOT NULL,
	"sentence" text NOT NULL,
	CONSTRAINT "story_grammar_story_id_item_code_pk" PRIMARY KEY("story_id","item_code")
);
--> statement-breakpoint
CREATE TABLE "story_words" (
	"story_id" text NOT NULL,
	"word" text NOT NULL,
	"sentence" text NOT NULL,
	"ru" text,
	"count" integer NOT NULL,
	CONSTRAINT "story_words_story_id_word_pk" PRIMARY KEY("story_id","word")
);
--> statement-breakpoint
ALTER TABLE "story_grammar" ADD CONSTRAINT "story_grammar_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_grammar" ADD CONSTRAINT "story_grammar_item_code_grammar_profile_items_code_fk" FOREIGN KEY ("item_code") REFERENCES "public"."grammar_profile_items"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_words" ADD CONSTRAINT "story_words_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "story_grammar_item_idx" ON "story_grammar" USING btree ("item_code");--> statement-breakpoint
CREATE INDEX "story_words_word_idx" ON "story_words" USING btree ("word");