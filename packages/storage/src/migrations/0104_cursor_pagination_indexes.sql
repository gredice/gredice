-- A deployment builds the marked indexes concurrently before this migration
-- runs, see docs/production-migrations.md. It then finds them and takes no
-- table locks. CREATE INDEX IF NOT EXISTS locks the table even when the index
-- exists, and locks on many tables in one transaction deadlock with live
-- requests. Any other database builds the missing indexes here.
SET LOCAL lock_timeout = '3s';
--> statement-breakpoint
DO $$
DECLARE
    statement text;
    index_name text;
    is_valid boolean;
BEGIN
    FOREACH statement IN ARRAY ARRAY[
        $index$CREATE INDEX "account_invitations_account_page_idx" ON "account_invitations" USING btree ("account_id","status","id")$index$,
        $index$CREATE INDEX "account_invitations_email_page_idx" ON "account_invitations" USING btree (lower("email"),"status","id")$index$,
        $index$CREATE INDEX "account_users_account_timeline_idx" ON "account_users" USING btree ("account_id","created_at","id")$index$,
        $index$CREATE INDEX "ai_chat_conversations_owner_activity_id_idx" ON "ai_chat_conversations" USING btree ("account_id","user_id",coalesce("last_message_at", "created_at"),"id" collate "C")$index$,
        $index$CREATE INDEX "automation_runs_timeline_idx" ON "automation_runs" USING btree ("created_at","id")$index$,
        $index$CREATE INDEX "cms_pages_news_timeline_idx" ON "cms_pages" USING btree ("content_kind","published_at","id") WHERE "cms_pages"."is_deleted" = false and "cms_pages"."state" = 'published' and "cms_pages"."published_at" is not null$index$,
        $index$CREATE INDEX "community_edit_requests_submitter_id_idx" ON "community_edit_requests" USING btree ("submitter_user_id","id")$index$,
        $index$CREATE INDEX "delivery_addresses_active_account_order_idx" ON "delivery_addresses" USING btree ("account_id","is_default","created_at","id") WHERE "delivery_addresses"."deleted_at" is null$index$,
        $index$CREATE INDEX "delivery_requests_created_at_id_idx" ON "delivery_requests" USING btree ("created_at","id")$index$,
        $index$CREATE INDEX "events_aggregate_created_id_idx" ON "events" USING btree ("aggregate_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST)$index$,
        $index$CREATE INDEX "events_photo_analysis_account_created_idx" ON "events" USING btree (("data"->>'accountId'),"created_at") WHERE "events"."type" in ('raisedBed.aiAnalysis', 'raisedBedField.aiAnalysis')$index$,
        $index$CREATE INDEX "feedbacks_timeline_idx" ON "feedbacks" USING btree ("created_at","id")$index$,
        $index$CREATE INDEX "garden_pack_purchases_account_timeline_idx" ON "garden_pack_purchases" USING btree ("account_id","created_at","id")$index$,
        $index$CREATE INDEX "garden_public_updated_id_idx" ON "gardens" USING btree ("updated_at" DESC NULLS FIRST,"id") WHERE "gardens"."is_public" and not "gardens"."is_deleted"$index$,
        $index$CREATE INDEX "garden_account_active_id_idx" ON "gardens" USING btree ("account_id","id") WHERE not "gardens"."is_deleted"$index$,
        $index$CREATE INDEX "invoices_account_timeline_idx" ON "invoices" USING btree ("account_id","issue_date","id") WHERE "invoices"."is_deleted" = false$index$,
        $index$CREATE INDEX "notifications_account_timeline_idx" ON "notifications" USING btree ("account_id","timestamp","created_at","id")$index$,
        $index$CREATE INDEX "survey_assignments_pending_account_created_id_idx" ON "survey_assignments" USING btree ("account_id","created_at","id") WHERE "survey_assignments"."status" in ('pending', 'started')$index$,
        $index$CREATE INDEX "time_slots_start_at_id_idx" ON "time_slots" USING btree ("start_at","id")$index$,
        $index$CREATE INDEX "user_favorites_user_timeline_idx" ON "user_favorites" USING btree ("user_id","updated_at","created_at","id")$index$,
        $index$CREATE INDEX "weather_history_timeline_idx" ON "weather_history" USING btree ("recorded_at","id")$index$
    ] LOOP
        index_name := substring(statement FROM 'CREATE INDEX "([^"]+)"');
        is_valid := (
            SELECT indisvalid FROM pg_index
            WHERE indexrelid = to_regclass(format('public.%I', index_name))
        );
        IF is_valid IS NULL THEN
            EXECUTE statement;
        ELSIF NOT is_valid THEN
            RAISE EXCEPTION 'Index % is invalid. Drop it and create it again', index_name;
        END IF;
    END LOOP;
END;
$$;
--> statement-breakpoint
-- The new indexes replace these. A deployment drops them beforehand, too.
DROP INDEX IF EXISTS "users_au_account_id_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "automation_runs_created_at_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "community_edit_requests_submitter_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "delivery_requests_created_at_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "time_slots_start_at_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "user_favorites_user_id_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "weather_history_recorded_at_idx";
