import 'server-only';
import { createHash } from 'node:crypto';
import { type AnchorPrice, serviceAnchorDate } from '@gredice/js/pricing';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { storage } from '..';
import { publicReadCached } from '../cache/publicReadCache';
import {
    anchorDateCutoff,
    resolveEntityAnchorPrice,
} from '../helpers/entityAnchorPrice';
import {
    attributeDefinitions,
    entityRevisions,
    type SelectEntityRevision,
} from '../schema';
import { getEntityAnchorPrices } from './entityAnchorPricesRepo';
import { indexPriceInputs, readPriceInputs } from './entityPriceInputs';

const DEFAULT_HISTORY_DAYS = 30;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export type EntityPriceHistoryRequest = {
    key: string;
    entityId: number;
    entityTypeName: string;
    attributeCategory: string;
    attributeName: string;
    currentPrice: number;
};

export type EntityPriceHistorySummary = {
    lowestPrice: number;
    lastChangedAt: Date | null;
    anchorPrice?: AnchorPrice | null;
};

type PriceRevision = Pick<
    SelectEntityRevision,
    | 'entityId'
    | 'attributeDefinitionId'
    | 'action'
    | 'previousValue'
    | 'nextValue'
    | 'createdAt'
>;

function attributePath(entityTypeName: string, category: string, name: string) {
    return `${entityTypeName}:${category}.${name}`;
}

function revisionPath(entityId: number, attributeDefinitionId: number) {
    return `${entityId}:${attributeDefinitionId}`;
}

function parsePrice(value: string | null) {
    if (value === null || value.trim().length === 0) {
        return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function isActualPriceChange(revision: PriceRevision) {
    if (revision.action !== 'attribute.updated') {
        return false;
    }

    const previousPrice = parsePrice(revision.previousValue);
    const nextPrice = parsePrice(revision.nextValue);
    return (
        previousPrice !== null &&
        nextPrice !== null &&
        previousPrice !== nextPrice
    );
}

export function summarizeEntityPriceHistory(
    request: EntityPriceHistoryRequest,
    attributeDefinitionId: number | undefined,
    revisions: ReadonlyArray<PriceRevision>,
): EntityPriceHistorySummary {
    if (attributeDefinitionId === undefined) {
        return {
            lowestPrice: request.currentPrice,
            lastChangedAt: null,
        };
    }

    const matchingRevisions = revisions.filter(
        (revision) =>
            revision.entityId === request.entityId &&
            revision.attributeDefinitionId === attributeDefinitionId,
    );
    const recordedPrices = matchingRevisions.flatMap((revision) =>
        [revision.previousValue, revision.nextValue]
            .map(parsePrice)
            .filter((price): price is number => price !== null),
    );
    const lastChange = matchingRevisions.find(isActualPriceChange);

    return {
        lowestPrice: Math.min(request.currentPrice, ...recordedPrices),
        lastChangedAt: lastChange?.createdAt ?? null,
    };
}

async function getMatchingDefinitions(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
) {
    const entityTypeNames = Array.from(
        new Set(requests.map((request) => request.entityTypeName)),
    );
    const categories = Array.from(
        new Set(requests.map((request) => request.attributeCategory)),
    );
    const names = Array.from(
        new Set(requests.map((request) => request.attributeName)),
    );

    const definitions = await storage()
        .select({
            id: attributeDefinitions.id,
            entityTypeName: attributeDefinitions.entityTypeName,
            category: attributeDefinitions.category,
            name: attributeDefinitions.name,
        })
        .from(attributeDefinitions)
        .where(
            and(
                inArray(attributeDefinitions.entityTypeName, entityTypeNames),
                inArray(attributeDefinitions.category, categories),
                inArray(attributeDefinitions.name, names),
                eq(attributeDefinitions.isDeleted, false),
            ),
        );
    const requestedPaths = new Set(
        requests.map((request) =>
            attributePath(
                request.entityTypeName,
                request.attributeCategory,
                request.attributeName,
            ),
        ),
    );
    return definitions.filter((definition) =>
        requestedPaths.has(
            attributePath(
                definition.entityTypeName,
                definition.category,
                definition.name,
            ),
        ),
    );
}

export async function getEntityPriceHistory(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    options?: { now?: Date; historyDays?: number; anchorDate?: string },
): Promise<Record<string, EntityPriceHistorySummary>> {
    if (requests.length === 0) {
        return {};
    }

    const now = options?.now ?? new Date();
    const historyDays = options?.historyDays ?? DEFAULT_HISTORY_DAYS;
    const since = new Date(now.getTime() - historyDays * MILLISECONDS_PER_DAY);
    const earliest = new Date(since);
    earliest.setUTCHours(0, 0, 0, 0);
    const { matchingDefinitions, revisions } =
        await publicReadCached(`price-history:${JSON.stringify(requests)}:${earliest.toISOString()}`, async () => {
            const matchingDefinitions = await getMatchingDefinitions(requests);
            const definitionIds = matchingDefinitions.map(
                (definition) => definition.id,
            );
            const entityIds = Array.from(
                new Set(requests.map((request) => request.entityId)),
            );
            const revisions =
                definitionIds.length === 0
                    ? []
                    : await storage()
                          .select({
                              entityId: entityRevisions.entityId,
                              attributeDefinitionId:
                                  entityRevisions.attributeDefinitionId,
                              action: entityRevisions.action,
                              previousValue: entityRevisions.previousValue,
                              nextValue: entityRevisions.nextValue,
                              createdAt: entityRevisions.createdAt,
                          })
                          .from(entityRevisions)
                          .where(
                              and(
                                  inArray(entityRevisions.entityId, entityIds),
                                  inArray(
                                      entityRevisions.attributeDefinitionId,
                                      definitionIds,
                                  ),
                                  gte(entityRevisions.createdAt, earliest),
                              ),
                          )
                          .orderBy(
                              desc(entityRevisions.createdAt),
                              desc(entityRevisions.id),
                          );
            return { matchingDefinitions, revisions };
        }, [
            'attribute_definitions',
            'entity_revisions',
            'entities',
            'entity_types',
        ]);
    const definitionIdsByPath = new Map(
        matchingDefinitions.map((definition) => [
            attributePath(
                definition.entityTypeName,
                definition.category,
                definition.name,
            ),
            definition.id,
        ]),
    );
    const revisionsByPath = new Map<string, PriceRevision[]>();

    for (const revision of revisions) {
        if (
            revision.attributeDefinitionId === null ||
            revision.createdAt < since ||
            revision.createdAt > now
        ) {
            continue;
        }
        const path = revisionPath(
            revision.entityId,
            revision.attributeDefinitionId,
        );
        const pathRevisions = revisionsByPath.get(path) ?? [];
        pathRevisions.push(revision);
        revisionsByPath.set(path, pathRevisions);
    }

    const anchors = options?.anchorDate
        ? await getEntityAnchorPrices(requests, options.anchorDate, now)
        : undefined;

    return Object.fromEntries(
        requests.map((request) => {
            const definitionId = definitionIdsByPath.get(
                attributePath(
                    request.entityTypeName,
                    request.attributeCategory,
                    request.attributeName,
                ),
            );
            const requestRevisions =
                definitionId === undefined
                    ? []
                    : (revisionsByPath.get(
                          revisionPath(request.entityId, definitionId),
                      ) ?? []);

            return [
                request.key,
                {
                    ...summarizeEntityPriceHistory(
                        request,
                        definitionId,
                        requestRevisions,
                    ),
                    ...(anchors
                        ? { anchorPrice: anchors[request.key] ?? null }
                        : {}),
                },
            ];
        }),
    );
}

// Only the five price fields rendered by the anonymous /cjenik catalogue.
// Generic lookups (including the CSV publisher) retain their own build scope.
const catalogAttributes = new Map([
    ['plant', 'prices.perPlant'],
    ['plantSort', 'prices.perPlant'],
    ['operation', 'prices.perOperation'],
    ['hqLocations', 'prices.pricePerKilometer'],
    ['sunflowerPackage', 'pricing.priceEur'],
]);
const maxCatalogItems = 4096;
const maxChangesPerItem = 64;
const windowMs = DEFAULT_HISTORY_DAYS * MILLISECONDS_PER_DAY;

function catalogRequest(request: EntityPriceHistoryRequest) {
    return (
        Number.isInteger(request.entityId) &&
        request.entityId > 0 &&
        request.entityId <= 2147483647 &&
        request.key === `${request.entityTypeName}:${request.entityId}` &&
        catalogAttributes.get(request.entityTypeName) ===
            `${request.attributeCategory}.${request.attributeName}` &&
        Number.isFinite(request.currentPrice) &&
        (request.currentPrice > 0 ||
            (request.entityTypeName === 'hqLocations' &&
                request.currentPrice === 0))
    );
}

const catalogDay = z
    .array(
        z.object({
            key: z.string(),
            changes: z
                .array(
                    z.object({
                        at: z.int(),
                        summary: z.object({
                            lowestPrice: z.number().nonnegative(),
                            lastChangedAt: z.date().nullable(),
                            anchorPrice: z
                                .object({
                                    date: z.literal(serviceAnchorDate),
                                    price: z.number().nonnegative(),
                                })
                                .nullable(),
                        }),
                    }),
                )
                .min(1)
                .max(maxChangesPerItem),
        }),
    )
    .max(maxCatalogItems);

async function readCatalogDay(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    start: number,
    now: Date,
) {
    const end = start + MILLISECONDS_PER_DAY;
    const [definitions, inputs] = await Promise.all([
        getMatchingDefinitions(requests),
        readPriceInputs(requests, new Date(end)),
    ]);
    const forRequest = indexPriceInputs(inputs);
    const cutoff = anchorDateCutoff(serviceAnchorDate).getTime();
    const rows = [];
    let cacheable = true;
    let changeCount = 0;
    for (const request of requests) {
        const { entity, revisions, referenceAt } = forRequest(request);
        // A directory edit can race the page's earlier published listing.
        if (
            !entity ||
            entity.isDeleted ||
            entity.state !== 'published' ||
            entity.entityTypeName !== request.entityTypeName
        )
            continue;

        const definitionId = definitions.findLast(
            (definition) =>
                definition.entityTypeName === request.entityTypeName &&
                definition.category === request.attributeCategory &&
                definition.name === request.attributeName,
        )?.id;
        const prices = revisions
            .filter(
                (r) =>
                    r.definitionId === definitionId &&
                    r.createdAt.getTime() >= start - windowMs,
            )
            .map((r) => ({ ...r, attributeDefinitionId: r.definitionId }));

        // The rolling bounds are both inclusive. A price enters at the edit
        // instant and drops out one millisecond after its 30-day anniversary.
        const times = new Set([start]);
        function addTime(time: number) {
            if (time > start && time < end) times.add(time);
        }
        addTime(cutoff);
        for (const revision of revisions) addTime(revision.createdAt.getTime());
        for (const revision of prices)
            addTime(revision.createdAt.getTime() + windowMs + 1);
        changeCount += times.size;
        if (times.size > maxChangesPerItem || changeCount > 2 * maxCatalogItems)
            cacheable = false;
        const changes = [];
        for (const at of cacheable
            ? [...times].sort((a, b) => a - b)
            : [now.getTime()]) {
            const instant = new Date(at);
            const history = referenceAt(instant);
            const active = prices.filter(
                (r) =>
                    r.createdAt <= instant &&
                    r.createdAt.getTime() >= at - windowMs,
            );
            const summary = {
                ...summarizeEntityPriceHistory(request, definitionId, active),
                anchorPrice: history
                    ? resolveEntityAnchorPrice({
                          ...history,
                          date: serviceAnchorDate,
                      })
                    : null,
            };
            // Do not publish timestamps of edits that leave prices unchanged.
            const previous = changes.at(-1)?.summary;
            if (
                previous &&
                previous.lowestPrice === summary.lowestPrice &&
                previous.lastChangedAt?.getTime() ===
                    summary.lastChangedAt?.getTime() &&
                previous.anchorPrice?.price === summary.anchorPrice?.price
            )
                continue;
            changes.push({ at, summary });
        }
        rows.push({ key: request.key, changes });
    }
    return { rows, cacheable: cacheable && rows.length === requests.length };
}

/** Called only with the full published, available WWW price list. */
export async function getPublicCatalogPriceHistory(
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
): Promise<Record<string, EntityPriceHistorySummary>> {
    if (!requests.length) return {};
    const now = new Date();
    const fallback = () =>
        getEntityPriceHistory(requests, { now, anchorDate: serviceAnchorDate });
    if (
        requests.length > maxCatalogItems ||
        !requests.every(catalogRequest) ||
        new Set(requests.map((r) => r.entityId)).size !== requests.length
    )
        return fallback();

    const start = new Date(now).setUTCHours(0, 0, 0, 0);
    const day = new Date(start).toISOString().slice(0, 10);
    const digest = createHash('sha256')
        .update(
            JSON.stringify(
                requests.map((r) => [
                    r.key,
                    r.entityId,
                    r.entityTypeName,
                    r.attributeCategory,
                    r.attributeName,
                    r.currentPrice,
                ]),
            ),
        )
        .digest('hex');
    // Never fill a partial catalogue or an overflow result. Those rows are
    // authoritative for this request only, just like a read with Redis offline.
    let live: Awaited<ReturnType<typeof readCatalogDay>> | undefined;
    const read = async () => {
        live = await readCatalogDay(requests, start, now);
        return live.cacheable ? { digest, rows: live.rows } : null;
    };
    const cached = await publicReadCached(
        `cjenik:history:v1:${DEFAULT_HISTORY_DAYS}:${serviceAnchorDate}:${day}:${digest}`,
        read,
        [
            'entities',
            'entity_types',
            'attribute_definitions',
            'attribute_values',
            'entity_revisions',
        ],
    );
    const rows =
        live?.rows ??
        validatedCatalogDay(
            cached?.digest === digest ? cached.rows : null,
            requests,
            start,
        ) ??
        (await readCatalogDay(requests, start, now)).rows;

    const result: Record<string, EntityPriceHistorySummary> = {};
    for (const { key, changes } of rows) {
        for (const { at, summary } of changes) {
            if (at > now.getTime()) break;
            result[key] = summary;
        }
    }
    return result;
}

function validatedCatalogDay(
    value: unknown,
    requests: ReadonlyArray<EntityPriceHistoryRequest>,
    start: number,
) {
    const parsed = catalogDay.safeParse(value);
    if (!parsed.success || parsed.data.length !== requests.length) return null;
    for (const [index, { key, changes }] of parsed.data.entries()) {
        const request = requests[index];
        if (request.key !== key || changes[0].at !== start) return null;
        let previous = start - 1;
        for (const { at, summary } of changes) {
            const changed = summary.lastChangedAt?.getTime();
            if (
                at <= previous ||
                at >= start + MILLISECONDS_PER_DAY ||
                summary.lowestPrice > request.currentPrice ||
                (changed !== undefined &&
                    (changed < at - windowMs || changed > at))
            )
                return null;
            previous = at;
        }
    }
    return parsed.data;
}
