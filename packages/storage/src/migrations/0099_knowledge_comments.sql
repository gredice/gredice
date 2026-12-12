CREATE TABLE "knowledge_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"parent_id" uuid,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"mentions" text[] NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"resolved_by" text,
	"deleted_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "knowledge_comments" ADD CONSTRAINT "knowledge_comments_item_id_knowledge_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."knowledge_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_comments" ADD CONSTRAINT "knowledge_comments_parent_id_knowledge_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."knowledge_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_comments_item_date_idx" ON "knowledge_comments" USING btree ("item_id","created_at");--> statement-breakpoint
CREATE INDEX "knowledge_comments_parent_idx" ON "knowledge_comments" USING btree ("parent_id");
