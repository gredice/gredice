import { timingSafeEqual } from 'node:crypto';
import { getPublicGardenRaisedBeds, getRaisedBeds } from '@gredice/storage';

function selectBaseline(headers: Headers) {
    if (
        process.env.TEST_ENV !== '1' ||
        headers.get('x-gredice-garden-beds-benchmark-mode') !== 'baseline'
    ) {
        return false;
    }
    const token = headers.get('x-gredice-garden-beds-benchmark-token');
    const secret = process.env.GREDICE_GARDEN_BEDS_BENCHMARK_SECRET;
    if (!token || !secret || secret.length < 32) return false;

    const expected = Buffer.from(secret);
    const candidate = Buffer.from(token);
    return (
        expected.length === candidate.length &&
        timingSafeEqual(expected, candidate)
    );
}

export function createPublicGardenRaisedBedRead(headers: Headers) {
    const baseline = selectBaseline(headers);
    let serverTiming: string | undefined;
    return {
        async readRaisedBeds(gardenId: number) {
            const start = performance.now();
            const read = baseline ? getRaisedBeds : getPublicGardenRaisedBeds;
            const beds = await read(gardenId);
            const reader = baseline ? 'Baseline' : 'TypeScript';
            serverTiming = `garden-raised-beds;dur=${(performance.now() - start).toFixed(2)};desc=${reader}`;
            return beds;
        },
        get serverTiming() {
            return serverTiming;
        },
    };
}
