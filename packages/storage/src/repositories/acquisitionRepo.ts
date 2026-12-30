import { createHash } from 'node:crypto';
import { parseAcquisition } from '@gredice/js/acquisition';
import { and, eq, sql } from 'drizzle-orm';
import {
    accountUsers,
    events,
    shoppingCartItems,
    shoppingCarts,
    users,
} from '../schema';
import { storage } from '../storage';
import { knownEventTypes } from './events/knownEventTypes';
import { createEvent } from './events/queries';

type Touch = NonNullable<ReturnType<typeof parseAcquisition>>;
const acquisition = knownEventTypes.acquisition;

export function acquisitionAggregateId(userId: string) {
    return createHash('sha256')
        .update(`gredice:acquisition:${userId}`)
        .digest('hex');
}

// Serialize retries on the user row. Only a recent signup or guest can acquire
// a source. The first valid entry survives guest promotion and OAuth redirects.
export async function recordAcquisitionOnce(
    userId: string,
    stage: 'entry' | 'registered',
    touch?: Touch,
) {
    const source =
        touch && parseAcquisition(`${touch.content_id}.${touch.channel}`);
    if (stage === 'entry' && !source) return;
    const aggregateId = acquisitionAggregateId(userId);
    await storage().transaction(async (db) => {
        const [user] = await db
            .select({
                id: users.id,
                guest: users.isTemporary,
                recent: sql<boolean>`${users.createdAt} >= now() - interval '30 minutes'`,
            })
            .from(users)
            .where(eq(users.id, userId))
            .for('update')
            .limit(1);
        if (!user) return;
        const [previous] = await db
            .select({ id: events.id })
            .from(events)
            .where(
                and(
                    eq(events.aggregateId, aggregateId),
                    eq(events.type, acquisition[stage]),
                ),
            )
            .limit(1);
        if (previous) return;
        if (stage === 'entry' && !user.recent && !user.guest) {
            const [signup] = await db
                .select({ id: events.id })
                .from(events)
                .where(
                    and(
                        eq(events.aggregateId, aggregateId),
                        eq(events.type, acquisition.registered),
                        sql`${events.createdAt} >= now() - interval '30 minutes'`,
                    ),
                )
                .limit(1);
            if (!signup) return;
        }
        await createEvent(
            {
                type: acquisition[stage],
                version: 1,
                aggregateId,
                data: stage === 'entry' ? source : {},
            },
            db,
        );
    });
}

// A report projection, never a webhook side effect. Rank over all historical
// purchases before filtering the report week so retries and later carts cannot
// create a second conversion. Only aggregate rows leave the database.
export function weeklyAcquisitionQuery(start: Date, end: Date) {
    const fields = knownEventTypes.raisedBedFields;
    const selected = knownEventTypes.raisedBedPlantings;
    return sql`
        WITH registrations AS (
            SELECT DISTINCT ON (aggregate_id) aggregate_id, created_at
            FROM ${events}
            WHERE type = ${acquisition.registered}
            ORDER BY aggregate_id, created_at, id
        ), entries AS (
            SELECT DISTINCT ON (aggregate_id) aggregate_id, data, created_at
            FROM ${events}
            WHERE type = ${acquisition.entry}
            ORDER BY aggregate_id, created_at, id
        ), owners AS (
            SELECT DISTINCT ON (account_id) account_id,
                encode(sha256(convert_to('gredice:acquisition:' || user_id, 'UTF8')), 'hex') AS owner
            FROM ${accountUsers}
            ORDER BY account_id, created_at, id
        ), purchases AS (
            SELECT DISTINCT ON (c.account_id) c.account_id, p.id, p.aggregate_id, p.created_at
            FROM ${events} p
            JOIN ${shoppingCartItems} i ON i.id::text = p.data #>> '{purchase,cartItemId}'
            JOIN ${shoppingCarts} c ON i.cart_id = c.id
            WHERE p.type IN (${fields.plantPlace}, ${selected.lifecycleStarted})
                AND c.account_id IS NOT NULL AND i.status = 'paid'
                AND i.entity_type_name = 'plantSort' AND i.entity_id = p.data->>'plantSortId'
                AND i.currency = 'eur' AND p.data #>> '{purchase,currency}' = 'eur'
                AND jsonb_typeof(p.data #> '{purchase,euroAmountCents}') = 'number'
                AND p.data #> '{purchase,euroAmountCents}' > '0'::jsonb
            ORDER BY c.account_id, p.created_at, p.id, i.id
        ), first_payment AS (
            SELECT o.owner, min(p.created_at) AS paid_at
            FROM purchases p JOIN owners o USING (account_id)
            GROUP BY o.owner
        ), milestones AS (
            SELECT r.aggregate_id AS owner, r.created_at, 'registration_completed' AS stage
            FROM registrations r
            UNION ALL
            SELECT r.aggregate_id, r.created_at, 'converted_within_28d'
            FROM registrations r JOIN first_payment f ON f.owner = r.aggregate_id
            WHERE f.paid_at >= r.created_at AND f.paid_at < r.created_at + interval '28 days'
            UNION ALL
            SELECT o.owner, p.created_at, 'first_paid_planting'
            FROM purchases p LEFT JOIN owners o USING (account_id)
            UNION ALL
            SELECT o.owner, s.created_at, 'first_planting_fulfilled'
            FROM purchases p LEFT JOIN owners o USING (account_id)
            -- A field can be planted again. Stop at the first replacement, cancellation or sowing.
            JOIN LATERAL (
                SELECT e.created_at, e.type, e.data->>'status' AS status
                FROM ${events} e
                WHERE e.aggregate_id = p.aggregate_id AND (e.created_at, e.id) > (p.created_at, p.id)
                    AND (e.type IN (${fields.plantPlace}, ${fields.delete}, ${selected.taskCancelled})
                        OR (e.type IN (${fields.plantUpdate}, ${selected.lifecycleStatusChanged},
                                ${selected.taskCompleted}, ${selected.taskVerified})
                            AND e.data->>'status' IN ('sowed', 'cancelled')))
                ORDER BY e.created_at, e.id
                LIMIT 1
            ) s ON s.status = 'sowed'
                AND s.type NOT IN (${fields.plantPlace}, ${fields.delete}, ${selected.taskCancelled})
        )
        SELECT to_char(date_trunc('week', m.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Zagreb'), 'YYYY-MM-DD') AS week,
            coalesce(a.data->>'page_group', 'unknown') AS page_group,
            coalesce(a.data->>'channel', 'unknown') AS channel,
            count(*) FILTER (WHERE stage = 'registration_completed')::int AS registrations,
            count(*) FILTER (WHERE stage = 'converted_within_28d')::int AS converted_28d,
            count(*) FILTER (WHERE stage = 'first_paid_planting')::int AS first_paid,
            count(*) FILTER (WHERE stage = 'first_planting_fulfilled')::int AS fulfilled
        FROM milestones m
        LEFT JOIN entries a ON a.aggregate_id = m.owner AND a.created_at <= m.created_at +
            CASE WHEN stage IN ('registration_completed', 'converted_within_28d')
                THEN interval '30 minutes' ELSE interval '0 minutes' END
        WHERE m.created_at >= ${start.toISOString()}::timestamp
            AND m.created_at < ${end.toISOString()}::timestamp
        GROUP BY 1, 2, 3
        ORDER BY 1, 2, 3
    `;
}
