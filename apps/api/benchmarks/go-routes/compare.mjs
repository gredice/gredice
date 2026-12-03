import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = new URL(process.env.BENCH_BASE_URL ?? 'http://127.0.0.1:38962');
assert(
    ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname),
    'The benchmark server must be local',
);

const workloadNames = [
    'weather-now',
    'farm-weather',
    'wallpaper',
    'garden-preview',
    'garden-stacks',
    'achievements',
];
const args = process.argv.slice(2);
const requestedWorkloads = args.filter((arg) => arg !== '--parity-only');
const workloads = requestedWorkloads.length
    ? requestedWorkloads
    : workloadNames;
for (const workload of workloads) {
    assert(workloadNames.includes(workload), `Unknown workload ${workload}`);
}
const variants = (workload) =>
    workload === 'garden-stacks'
        ? ['node', 'node-indexed', 'go']
        : ['node', 'go'];
function url(runtime, workload) {
    const route = runtime === 'node-indexed' ? 'node' : runtime;
    const target = new URL(`/${route}?workload=${workload}`, base);
    if (runtime === 'node-indexed') target.searchParams.set('mode', 'indexed');
    return target.href;
}

const parityWorkloads = workloads.some(
    (workload) => workload === 'weather-now' || workload === 'farm-weather',
)
    ? [...workloads, 'weather-forecast']
    : workloads;

for (const workload of parityWorkloads) {
    const results = [];
    for (const runtime of variants(workload)) {
        const response = await fetch(url(runtime, workload), {
            signal: AbortSignal.timeout(30_000),
        });
        assert.equal(
            response.status,
            200,
            `${runtime} ${workload}: ${response.status} ${response.statusText}`,
        );
        results.push(await response.json());
    }
    for (const result of results.slice(1)) {
        assert.deepEqual(result, results[0], `Response parity for ${workload}`);
    }
}
console.error(`Response parity passed for ${parityWorkloads.join(', ')}.`);

if (process.argv.includes('--parity-only')) {
    process.exit(0);
}

const script = fileURLToPath(new URL('./load.js', import.meta.url));
const vusCounts = (process.env.BENCH_VUS_COUNTS ?? '1,4').split(',');
for (const vus of vusCounts) {
    for (const [index, workload] of workloads.entries()) {
        const runtimes = variants(workload);
        const reverse = (Number(vus) + index) % 2 === 0;
        const order = reverse ? [...runtimes].reverse() : runtimes;
        for (const runtime of order) {
            const result = spawnSync('k6', ['run', '--quiet', script], {
                encoding: 'utf8',
                env: {
                    ...process.env,
                    BENCH_URL: url(runtime, workload),
                    BENCH_VUS: vus,
                },
                timeout: 90_000,
            });
            assert.ifError(result.error);
            assert.equal(result.status, 0, result.stderr || result.stdout);
            console.log(
                JSON.stringify({
                    workload,
                    runtime,
                    vus: Number(vus),
                    ...JSON.parse(result.stdout),
                }),
            );
        }
    }
}
