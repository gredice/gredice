import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { grediceCached, grediceCacheKeys } from '@gredice/storage';
import { Pool } from 'pg';
import { defineApiRoute } from '../http/apiRoute';

let pool: Pool | undefined;
let statement: Promise<string> | undefined;

async function loadCounts() {
    pool ??= new Pool({ connectionString: process.env.POSTGRES_URL });
    statement ??= readFile(
        join(process.cwd(), 'internal/plantstatistics/counts.sql'),
        'utf8',
    );
    const { rows } = await pool.query<{
        plants: string;
        plant_sorts: string;
        planted_plants: string;
    }>(await statement);
    const [row] = rows;
    if (!row) throw new Error('Plant statistics query did not return a row');
    return [
        Number(row.plants),
        Number(row.plant_sorts),
        Number(row.planted_plants),
    ];
}

export function usePlantStatisticsBenchmark(request: Request) {
    const token = request.headers.get('x-gredice-plant-statistics-token');
    const secret = process.env.GREDICE_PLANT_STATISTICS_BENCHMARK_SECRET;
    if (
        process.env.TEST_ENV !== '1' ||
        request.headers.get('x-gredice-plant-statistics-mode') !==
            'typescript' ||
        !token ||
        !secret ||
        secret.length < 32
    ) {
        return false;
    }
    const candidate = Buffer.from(token);
    const expected = Buffer.from(secret);
    return (
        candidate.length === expected.length &&
        timingSafeEqual(candidate, expected)
    );
}

export const readOptimizedPlantStatistics = defineApiRoute()(
    '/plants',
    async (context) => {
        try {
            let hit = true;
            const [totalPlants, totalPlantSorts, totalPlantedPlants] =
                await grediceCached(
                    grediceCacheKeys.publicPlantStatistics,
                    () => {
                        hit = false;
                        return loadCounts();
                    },
                    45 * 60,
                );
            context.header(
                'Server-Timing',
                `plant-statistics;desc=TypeScript${hit ? 'Hit' : 'Miss'}`,
            );
            return context.json({
                totalPlants,
                totalPlantSorts,
                totalPlantedPlants,
            });
        } catch (error) {
            console.error('Error fetching optimized plant statistics:', error);
            return context.json(
                { error: 'Failed to fetch plant statistics' },
                { status: 500 },
            );
        }
    },
).handler;
