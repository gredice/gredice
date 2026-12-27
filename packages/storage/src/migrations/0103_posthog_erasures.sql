CREATE TABLE "posthog_erasures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distinct_id" text,
	"person_id" uuid,
	"submitted_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claim_id" uuid,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posthog_erasures_distinct_id_unique" UNIQUE("distinct_id")
);
--> statement-breakpoint
CREATE INDEX "posthog_erasures_due_idx" ON "posthog_erasures" USING btree ("due_at");
