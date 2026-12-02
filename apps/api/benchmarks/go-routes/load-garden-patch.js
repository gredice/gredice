import { check } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { gardenPatchMoves } from './garden-patch-operations.mjs';

export const options = {
    vus: Number(__ENV.BENCH_VUS),
    duration: __ENV.BENCH_DURATION || '6s',
    thresholds: { checks: ['rate==1'], http_req_failed: ['rate==0'] },
    summaryTrendStats: ['med', 'p(95)', 'p(99)'],
    discardResponseBodies: true,
};

const fixtures = JSON.parse(open(__ENV.BENCH_AUTH_FILE));
const starts = JSON.parse(__ENV.BENCH_PATCH_STARTS);

const moveCount = Number(__ENV.BENCH_PATCH_MOVES);
let startY;

export default function () {
    const garden = fixtures[exec.vu.idInTest - 1];
    startY ??= starts[garden.id];
    const endY = startY === 1 ? 3 : 1;
    const response = http.patch(
        `${__ENV.BENCH_BASE_URL}/api/gardens/${garden.id}/stacks`,
        JSON.stringify(gardenPatchMoves(garden.id, startY, endY, moveCount)),
        {
            headers: {
                Authorization: `Bearer ${garden.token}`,
                'Content-Type': 'application/json',
            },
            tags: { name: 'PATCH /api/gardens/:gardenId/stacks' },
        },
    );
    check(response, {
        'PATCH committed': (value) => value.status === 200,
    });
    if (response.status === 200) startY = endY;
}

export function handleSummary(data) {
    return {
        stdout: `${JSON.stringify({
            httpMs: data.metrics.http_req_duration.values,
            throughput: data.metrics.http_reqs.values.rate,
            requests: data.metrics.http_reqs.values.count,
            checks: data.metrics.checks.values.rate,
        })}\n`,
    };
}
