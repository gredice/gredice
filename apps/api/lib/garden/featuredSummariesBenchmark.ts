import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getAchievementDefinitions } from '@gredice/js/achievements';
import { userIdToPublicId } from '@gredice/js/publicId';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import {
    grediceCached,
    grediceCacheKeys,
    reduceRaisedBedFieldWithEvents,
} from '@gredice/storage';
import { Pool } from 'pg';
import { featuredPublicGardenSummariesRoute } from './featuredPublicGardenSummariesRoute';

const cacheTtl = 45 * 60;
const achievementKeys = getAchievementDefinitions().map(({ key }) => key);
type Field = Parameters<typeof reduceRaisedBedFieldWithEvents>[0];
type FieldEvent = Parameters<typeof reduceRaisedBedFieldWithEvents>[1][number];
type FieldRow = [
    gardenId: number,
    id: number,
    raisedBedId: number,
    positionIndex: number,
    createdAt: Date,
    updatedAt: Date,
    eventId: number,
    type: string,
    version: number,
    eventAt: Date,
    data: FieldEvent['data'],
];

let connection: Pool | undefined;
let rankSql: Promise<string> | undefined;
let metadataSql: Promise<string> | undefined;
let fieldsSql: Promise<string> | undefined;

function pool() {
    connection ??= new Pool({ connectionString: process.env.POSTGRES_URL });
    return connection;
}

async function loadCountPairs() {
    fieldsSql ??= readFile(
        join(process.cwd(), 'internal/gardenbeds/public_field_inputs.sql'),
        'utf8',
    );
    const { rows } = await pool().query<FieldRow>({
        text: await fieldsSql,
        rowMode: 'array',
    });
    const counts = new Map<number, number>();
    let field: Field | undefined;
    let garden = 0;
    let aggregateId = '';
    const history: FieldEvent[] = [];

    function count() {
        if (!field) return;
        const reduced = reduceRaisedBedFieldWithEvents(field, history);
        if (reduced.active && typeof reduced.plantSortId === 'number')
            counts.set(garden, (counts.get(garden) ?? 0) + 1);
    }

    for (const [
        gardenId,
        id,
        raisedBedId,
        positionIndex,
        createdAt,
        updatedAt,
        eventId,
        type,
        version,
        eventAt,
        data,
    ] of rows) {
        if (field?.id !== id) {
            count();
            field = {
                id,
                raisedBedId,
                positionIndex,
                createdAt,
                updatedAt,
                isDeleted: false,
            };
            garden = gardenId;
            aggregateId = `${raisedBedId}|${positionIndex}`;
            history.length = 0;
        }
        history.push({
            id: eventId,
            type,
            version,
            createdAt: eventAt,
            data,
            aggregateId,
        });
    }
    count();
    return Array.from(counts);
}

async function rank() {
    rankSql ??= readFile(
        join(process.cwd(), 'internal/publicgarden/featured_rank.sql'),
        'utf8',
    );
    const { rows } = await pool().query<{ id: number; like_count: number }>(
        await rankSql,
    );
    if (rows.length === 0) return [];
    const counts = new Map(
        await grediceCached(
            grediceCacheKeys.publicGardenActivePlantCounts,
            loadCountPairs,
            cacheTtl,
        ),
    );
    return rows
        .sort(
            (a, b) =>
                b.like_count - a.like_count ||
                (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0),
        )
        .slice(0, 10)
        .map(({ id }) => ({ id }));
}

const optimized = featuredPublicGardenSummariesRoute(async () => {
    const ranked = await grediceCached(
        grediceCacheKeys.featuredPublicGardenIds,
        rank,
        cacheTtl,
    );
    if (ranked.length === 0) return [];
    metadataSql ??= readFile(
        join(process.cwd(), 'internal/publicgarden/featured_metadata.sql'),
        'utf8',
    );
    const { rows } = await pool().query<
        [
            number,
            string,
            string | null,
            string | null,
            string | null,
            number,
            string | null,
            string | null,
        ]
    >({
        text: await metadataSql,
        values: [ranked.map(({ id }) => id), achievementKeys],
        rowMode: 'array',
    });
    return rows.map(
        ([
            id,
            name,
            userId,
            displayName,
            avatarUrl,
            achievementCount,
            dayPreviewImageUrl,
            nightPreviewImageUrl,
        ]) => ({
            garden: { id, name },
            owner: userId
                ? {
                      publicId: userIdToPublicId(userId),
                      displayName: safeUserDisplayName(
                          displayName,
                          'Korisnik Gredica',
                      ),
                      avatarUrl,
                      achievementCount,
                  }
                : null,
            dayPreviewImageUrl,
            nightPreviewImageUrl,
        }),
    );
}).handler;

export async function optimizedFeaturedSummariesBenchmark(request: Request) {
    const secret = process.env.GREDICE_FEATURED_SUMMARIES_BENCHMARK_SECRET;
    const token = request.headers.get('x-gredice-featured-benchmark-token');
    if (
        process.env.TEST_ENV !== '1' ||
        request.headers.get('x-gredice-featured-benchmark-mode') !==
            'typescript' ||
        !token ||
        !secret ||
        secret.length < 32
    )
        return null;
    const candidate = Buffer.from(token);
    const expected = Buffer.from(secret);
    if (
        candidate.length !== expected.length ||
        !timingSafeEqual(candidate, expected)
    )
        return null;
    const response = await optimized(request);
    response.headers.set('X-Gredice-Benchmark-Runtime', 'TypeScript');
    return response;
}
