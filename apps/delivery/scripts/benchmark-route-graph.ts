import assert from 'node:assert/strict';
import {
    DeliveryRouteGraphPlanningError,
    solveDeliveryRouteGraph,
} from '../lib/deliveryRouteGraph';
import { deliveryRouteGraphBenchmarkFixture } from '../lib/deliveryRouteGraphBenchmarkFixture';
import { tryGoDeliveryRouteGraph } from '../lib/deliveryRouteGraphGo';

function median(samples: number[]) {
    return samples.toSorted((a, b) => a - b)[Math.floor(samples.length / 2)];
}

const origin = new URL(process.env.GREDICE_DELIVERY_GO_ORIGIN ?? '');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname));
const unauthorized = await fetch(new URL('/api/internal/route-graph', origin), {
    method: 'POST',
    body: '{}',
});
assert.equal(unauthorized.status, 401);

const unsolved = deliveryRouteGraphBenchmarkFixture(12, false);
const { departureAt } = unsolved;
for (const input of [
    { ...unsolved, legs: [] },
    {
        ...unsolved,
        nodes: unsolved.nodes.map((node) =>
            node.kind === 'customer'
                ? { ...node, windowEndAt: departureAt }
                : node,
        ),
    },
    {
        ...unsolved,
        nodes: unsolved.nodes.map((node) =>
            node.key === unsolved.originKey
                ? { ...node, windowEndAt: departureAt }
                : node,
        ),
    },
]) {
    const expected = (() => {
        try {
            solveDeliveryRouteGraph(input);
        } catch (error) {
            assert.ok(error instanceof DeliveryRouteGraphPlanningError);
            return {
                name: error.name,
                code: error.code,
                nodeKey: error.nodeKey,
                deliveryRequestId: error.deliveryRequestId,
                message: error.message,
            };
        }
        assert.fail('Expected infeasibility');
    })();
    await assert.rejects(tryGoDeliveryRouteGraph(input), expected);
}

const requestedCounts = process.argv.slice(2).map(Number);
const counts = requestedCounts.length
    ? requestedCounts
    : [8, 12, 16, 20, 27, 28];
assert(
    counts.every(
        (count) => Number.isInteger(count) && count >= 4 && count <= 28,
    ),
);
for (const count of counts) {
    const groups = [];
    for (const constrained of [false, true]) {
        const input = deliveryRouteGraphBenchmarkFixture(count, constrained);
        const baseline = solveDeliveryRouteGraph(input);
        assert.deepEqual(
            await tryGoDeliveryRouteGraph(input),
            baseline,
            `route parity for ${count} nodes`,
        );
        const samples = { typescript: [] as number[], go: [] as number[] };
        for (let iteration = 0; iteration < 5; iteration++) {
            const order =
                iteration % 2 === 0
                    ? (['typescript', 'go'] as const)
                    : (['go', 'typescript'] as const);
            for (const engine of order) {
                const start = performance.now();
                const plan =
                    engine === 'go'
                        ? await tryGoDeliveryRouteGraph(input)
                        : solveDeliveryRouteGraph(input);
                samples[engine].push(performance.now() - start);
                assert.deepEqual(plan, baseline);
            }
        }
        groups.push({
            shape: constrained ? 'sparse-windows' : 'dense',
            typescriptMs: median(samples.typescript),
            goMs: median(samples.go),
        });
    }
    console.log(JSON.stringify({ nodes: count, groups }));
}
