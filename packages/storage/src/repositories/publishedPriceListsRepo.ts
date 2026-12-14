import 'server-only';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { storage } from '..';
import { publicReadCached } from '../cache/publicReadCache';
import { signalAutomationEventWrite } from '../dueWork';
import { priceListCsv, priceListFilename } from '../helpers/priceListCsv';
import { events } from '../schema';
import { getPublicServicePriceList } from './publicPriceCatalogRepo';

const type = 'pricing.catalog.published';
const aggregateId = 'public-service-price-list';
const version = 2;
const snapshotSchema = z.object({
    csv: z.string(),
    day: z.string(),
    observedAt: z.string().optional(),
});
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Zagreb',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

function toPriceList(row: typeof events.$inferSelect) {
    const snapshot = snapshotSchema.parse(row.data);
    return {
        id: row.id,
        createdAt: row.createdAt,
        filename: priceListFilename(row),
        csv: snapshot.csv,
    };
}

export async function publishPublicPriceList() {
    // Catalog readers use their own connections, so do not hold a transaction
    // while loading them. The observation timestamp rejects late stale writers.
    const observedAt = new Date();
    const csv = priceListCsv(await getPublicServicePriceList());
    return storage().transaction(async (tx) => {
        await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${aggregateId}))`,
        );
        const now = new Date();
        const day = dayFormatter.format(now);
        const [latest] = await tx
            .select()
            .from(events)
            .where(
                and(eq(events.type, type), eq(events.aggregateId, aggregateId)),
            )
            .orderBy(desc(events.id))
            .limit(1);
        if (latest) {
            const previous = snapshotSchema.parse(latest.data);
            if (
                new Date(previous.observedAt ?? latest.createdAt) > observedAt
            ) {
                return toPriceList(latest);
            }
            if (
                latest.version === version &&
                previous.csv === csv &&
                previous.day === day
            ) {
                return toPriceList(latest);
            }
        }
        const [saved] = await signalAutomationEventWrite(
            tx
                .insert(events)
                .values({
                    type,
                    aggregateId,
                    version,
                    createdAt: now,
                    data: { csv, day, observedAt: observedAt.toISOString() },
                })
                .returning(),
        );
        if (!saved) throw new Error('Price list was not saved');
        return toPriceList(saved);
    });
}

export async function getPublishedPriceLists(now = new Date()) {
    const rows = await storage()
        .select()
        .from(events)
        .where(
            and(
                eq(events.type, type),
                eq(events.aggregateId, aggregateId),
                gte(
                    events.createdAt,
                    new Date(now.getTime() - 30 * 86_400_000),
                ),
                lte(events.createdAt, now),
            ),
        )
        .orderBy(desc(events.id));
    return rows.map(toPriceList);
}

export async function getPublishedPriceListArchive(now = new Date()) {
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const start = new Date(since);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setUTCHours(24, 0, 0, 0);
    const prices =
        await publicReadCached(`published-price-list-archive:${start.toISOString()}`, async () => {
            return storage()
                .select({ id: events.id, createdAt: events.createdAt })
                .from(events)
                .where(
                    and(
                        eq(events.type, type),
                        eq(events.aggregateId, aggregateId),
                        gte(events.createdAt, start),
                        lte(events.createdAt, end),
                    ),
                )
                .orderBy(desc(events.id));
        }, ['events:price-list']);
    return prices.filter(
        (price) => price.createdAt >= since && price.createdAt <= now,
    );
}

export async function getPublishedPriceList(id?: number) {
    return publicReadCached(`published-price-list:${id ?? 'latest'}`, async () => {
        const [row] = await storage()
            .select()
            .from(events)
            .where(
                and(
                    eq(events.type, type),
                    eq(events.aggregateId, aggregateId),
                    id === undefined ? undefined : eq(events.id, id),
                ),
            )
            .orderBy(desc(events.id))
            .limit(1);
        return row ? toPriceList(row) : null;
    }, ['events:price-list']);
}
