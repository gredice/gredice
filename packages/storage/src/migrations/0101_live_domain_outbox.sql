CREATE TABLE "live_domain_outbox" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "live_domain_outbox_due_idx" ON "live_domain_outbox" USING btree ("due_at");
--> statement-breakpoint
-- Keep the trigger and bootstrap on exactly the public domain catalog.
CREATE FUNCTION public.live_domain_type(text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT $1 IN (
        'garden.create',
        'garden.blockPlace',
        'raisedBed.create',
        'raisedBed.place',
        'raisedBed.weedState.set',
        'raisedBedField.create',
        'raisedBedField.plantPlace',
        'raisedBedField.plantSchedule',
        'raisedBedField.plantUpdate',
        'raisedBedField.plantBlock',
        'raisedBedField.plantReplaceSort',
        'raisedBedField.weedState.set',
        'raisedBedPlanting.lifecycle.started',
        'raisedBedPlanting.lifecycle.statusChanged',
        'raisedBedPlanting.task.scheduled',
        'raisedBedPlanting.task.assigned',
        'raisedBedPlanting.task.completed',
        'raisedBedPlanting.task.verified',
        'operation.acceptance',
        'operation.assign',
        'operation.schedule',
        'operation.complete',
        'operation.completionEvidence.update',
        'operation.verify',
        'operation.block',
        'operation.fail',
        'operation.cancel',
        'approvalRequest.create',
        'approvalRequest.approve',
        'delivery.request.created',
        'delivery.request.confirmed',
        'delivery.request.preparing',
        'delivery.request.ready',
        'delivery.request.route_started',
        'delivery.request.route_progress',
        'delivery.request.arrived',
        'delivery.request.fulfilled',
        'account.create',
        'user.create',
        'account.referral.v1',
        'account.earnSunflowers',
        'account.earnSunflowerDrop',
        'account.spendSunflowers',
        'occasion.advent.calendar.open',
        'checkout.operation.created',
        'inventory.add',
        'inventory.consume',
        'transaction.create',
        'invoice.paid',
        'receipt.fiscalize'
    )
$$;
--> statement-breakpoint
-- No shared row lock between business transactions. Restricted writers need
-- no direct grants on the queue or sequence. Never copy identifiers or data.
CREATE FUNCTION public.enqueue_live_domain() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
    IF public.live_domain_type(OLD.type) OR public.live_domain_type(NEW.type) THEN
        INSERT INTO public.live_domain_outbox DEFAULT VALUES;
        IF public.live_domain_type(NEW.type) AND isfinite(NEW.created_at)
            AND NEW.created_at AT TIME ZONE 'UTC' > transaction_timestamp() THEN
            INSERT INTO public.live_domain_outbox (due_at) VALUES (NEW.created_at AT TIME ZONE 'UTC');
        END IF;
    END IF;
    RETURN NULL;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.enqueue_live_domain() FROM PUBLIC;
--> statement-breakpoint
SET LOCAL lock_timeout = '3s';
--> statement-breakpoint
CREATE TRIGGER live_domain_changed
AFTER INSERT OR DELETE OR UPDATE OF id, type, created_at ON public.events
FOR EACH ROW EXECUTE FUNCTION public.enqueue_live_domain();
--> statement-breakpoint
INSERT INTO public.live_domain_outbox DEFAULT VALUES;
--> statement-breakpoint
INSERT INTO public.live_domain_outbox (due_at)
SELECT DISTINCT created_at AT TIME ZONE 'UTC' FROM public.events
WHERE created_at > (now() AT TIME ZONE 'UTC') AND isfinite(created_at)
    AND public.live_domain_type(type);
