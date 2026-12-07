import { timingSafeEqual } from 'node:crypto';

export function isLegacyPlantStatisticsBenchmark(request: Request) {
    const token = request.headers.get('x-gredice-plant-statistics-token');
    const secret = process.env.GREDICE_PLANT_STATISTICS_BENCHMARK_SECRET;
    if (
        process.env.TEST_ENV !== '1' ||
        request.headers.get('x-gredice-plant-statistics-mode') !== 'baseline' ||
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
