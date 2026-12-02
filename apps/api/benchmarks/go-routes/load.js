import { check } from 'k6';
import http from 'k6/http';
import { Trend } from 'k6/metrics';

const workloadTime = new Trend('workload_ms', true);
const url = __ENV.BENCH_URL;
if (!url) throw new Error('Set BENCH_URL to one benchmark route');

export const options = {
    vus: Number(__ENV.BENCH_VUS || '1'),
    duration: __ENV.BENCH_DURATION || '6s',
    thresholds: { checks: ['rate==1'], http_req_failed: ['rate==0'] },
    summaryTrendStats: ['med', 'p(95)', 'p(99)'],
    discardResponseBodies: true,
};

export default function () {
    const response = http.get(url);
    const duration = Number(
        /^workload;dur=(\d+(?:\.\d+)?)$/.exec(
            response.headers['Server-Timing'] || '',
        )?.[1],
    );
    check(response, {
        'response is 200': (value) => value.status === 200,
        'workload timing is present': () => Number.isFinite(duration),
    });
    if (Number.isFinite(duration)) workloadTime.add(duration);
}

export function handleSummary(data) {
    return {
        stdout: `${JSON.stringify({
            httpMs: data.metrics.http_req_duration.values,
            workloadMs: data.metrics.workload_ms?.values,
            throughput: data.metrics.http_reqs.values.rate,
            requests: data.metrics.http_reqs.values.count,
            checks: data.metrics.checks.values.rate,
        })}\n`,
    };
}
