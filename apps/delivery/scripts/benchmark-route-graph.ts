import assert from 'node:assert/strict';
import { solveDeliveryRouteGraph } from '../lib/deliveryRouteGraph';
import { deliveryRouteGraphBenchmarkFixture } from '../lib/deliveryRouteGraphBenchmarkFixture';

const suppliedCounts = process.argv.slice(2).map(Number);
const counts = suppliedCounts.length > 0 ? suppliedCounts : [12, 20, 27];
assert(
    counts.every(
        (count) => Number.isInteger(count) && count >= 4 && count <= 28,
    ),
);

for (const nodes of counts) {
    for (const constrained of [false, true]) {
        const input = deliveryRouteGraphBenchmarkFixture(nodes, constrained);
        const baseline = solveDeliveryRouteGraph(input);
        const samples: number[] = [];
        for (let iteration = 0; iteration < 15; iteration++) {
            const startedAt = performance.now();
            const plan = solveDeliveryRouteGraph(input);
            samples.push(performance.now() - startedAt);
            assert.deepEqual(plan, baseline);
        }
        samples.sort((first, second) => first - second);
        console.log(
            JSON.stringify({
                nodes,
                shape: constrained ? 'sparse-windows' : 'dense',
                p50Ms: samples[7],
                p95Ms: samples[14],
            }),
        );
    }
}
