import {
    domainCategoryLimit,
    domainLiveEventTypeEntries,
    domainPulse,
    domainWindowHours,
} from '@gredice/js/liveActivity';
import { inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { liveDomainOutbox } from '../schema';
import { storage } from '../storage';

const resultRows = z.object({ rows: z.array(z.unknown()) });
const types = domainLiveEventTypeEntries.map((entry) => entry.type);
const categories = domainLiveEventTypeEntries.map((entry) => entry.category);

// Serialize only snapshot construction, never business writers or HTTP. READ
// COMMITTED obtains a fresh snapshot after the lock, then again after picking
// markers. Every picked mutation is visible to the ranking query. Concurrent
// mutations can appear early, but their own markers remain pending.
export async function prepareLiveDomain() {
    return storage().transaction(
        async (tx) => {
            await tx.execute(sql`set local statement_timeout = '8s'`);
            await tx.execute(sql`select pg_advisory_xact_lock(720446527, 1)`);
            const pending = await tx
                .select({ id: liveDomainOutbox.id })
                .from(liveDomainOutbox)
                .where(
                    lte(
                        liveDomainOutbox.dueAt,
                        sql`date_trunc('milliseconds',statement_timestamp())`,
                    ),
                )
                .orderBy(liveDomainOutbox.dueAt)
                .limit(4096);
            if (!pending.length) return null;
            const clock = await tx.execute(
                sql`select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as cutoff`,
            );
            const { cutoff } = z
                .object({ cutoff: z.number().int() })
                .parse(resultRows.parse(clock).rows[0]);
            // Reserve a fresh fence even when retrying the very same markers.
            const fence = await tx.execute(
                sql`select nextval('live_domain_outbox_id_seq')::text as version`,
            );
            const { version } = z
                .object({ version: z.string() })
                .parse(resultRows.parse(fence).rows[0]);
            const result = await tx.execute(sql`
            with catalog(type, category) as (
                select * from unnest(${sql.param(types)}::text[], ${sql.param(categories)}::text[])
            ), ranked as (
                select e.id, e.type, e.created_at, row_number() over (
                    partition by catalog.category order by e.created_at desc, e.id desc
                ) as rank
                from events e join catalog on catalog.type = e.type
                where e.created_at between (${new Date(cutoff).toISOString()}::timestamptz at time zone 'UTC') - ${domainWindowHours} * interval '1 hour'
                    and (${new Date(cutoff).toISOString()}::timestamptz at time zone 'UTC')
            )
            select id::text as key, type, floor(extract(epoch from created_at)*1000)::float8 as time
            from ranked where rank <= ${domainCategoryLimit} order by created_at, id
        `);
            const rows = z
                .array(
                    z.object({
                        key: z.string(),
                        type: z.string(),
                        time: z.number(),
                    }),
                )
                .parse(resultRows.parse(result).rows);
            const events = rows.map(({ key, type, time }) =>
                domainPulse({
                    id: key,
                    type,
                    occurredAt: new Date(time),
                    source: 'gredice',
                    eventCount: 1,
                }),
            );
            return {
                publication: { version, cutoff, events },
                markers: pending.map((row) => row.id),
            };
        },
        { isolationLevel: 'read committed' },
    );
}

export async function acknowledgeLiveDomain(markers: bigint[]) {
    // IDs can commit out of order. Never delete through a high-water mark.
    await storage()
        .delete(liveDomainOutbox)
        .where(inArray(liveDomainOutbox.id, markers));
}
