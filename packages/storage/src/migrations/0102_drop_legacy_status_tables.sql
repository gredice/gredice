-- Status moved its GitHub and Vercel history and replay markers to Azure.
-- Stop if a legacy writer resumed after the verified cutover. Drizzle runs
-- the check and both drops in one transaction. Never cascade to consumers.
SET LOCAL lock_timeout = '3s';
--> statement-breakpoint
LOCK TABLE public.status_live_events, public.status_live_ingest_deliveries
    IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
DECLARE
    retired_at CONSTANT timestamptz := '2026-12-16 01:10:00+00';
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.status_live_events
        WHERE updated_at >= retired_at OR created_at >= retired_at
    ) OR EXISTS (
        SELECT 1 FROM public.status_live_ingest_deliveries
        WHERE received_at >= retired_at
    ) THEN
        RAISE EXCEPTION 'Unexpected Status writes after Azure cutover';
    END IF;
END;
$$;
--> statement-breakpoint
DROP TABLE public.status_live_events, public.status_live_ingest_deliveries RESTRICT;
