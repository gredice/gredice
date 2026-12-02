import assert from 'node:assert/strict';
import {
    type DeliveryRouteGraphNode,
    DeliveryRouteGraphPlanningError,
    type SolveDeliveryRouteGraphInput,
    solveDeliveryRouteGraph,
} from '../lib/deliveryRouteGraph';
import { tryGoDeliveryRouteGraph } from '../lib/deliveryRouteGraphGo';

const departureAt = new Date('2026-07-15T08:00:00.500Z');

function fixture(
    nodesCount: number,
    constrained: boolean,
): SolveDeliveryRouteGraphInput {
    const originKey = 'pickup:0';
    const nodes = Array.from(
        { length: nodesCount },
        (_, index): DeliveryRouteGraphNode => {
            const coordinates = {
                latitude: 45.8 + (index % 10) / 100,
                longitude: 15.9 + (index % 7) / 100,
            };
            if (index < 3) {
                return {
                    kind: 'pickup',
                    key: `pickup:${index}`,
                    ...coordinates,
                    serviceSeconds: 240,
                };
            }
            const windowStartAt = new Date(
                departureAt.getTime() + (index % 4) * 300_000,
            );
            const windowEndAt = new Date(
                departureAt.getTime() + (index === 3 ? 1_350_000 : 21_600_000),
            );
            return {
                kind: 'customer',
                key: `customer:10:županijska ulica ${index},10000 zagreb,hr`,
                ...coordinates,
                serviceSeconds: 180,
                requiredPickupKey: `pickup:${index % 3}`,
                ...(constrained ? { windowStartAt, windowEndAt } : {}),
            };
        },
    );
    const legs = nodes.flatMap((from, i) =>
        nodes.flatMap((to, j) => {
            if (i === j || (constrained && (i + j) % 11 === 10 && j !== i + 1))
                return [];
            const travelSeconds = 60 + (((i + 19) * (j + 7) * 23) % 70);
            const distanceMeters = 430 + (((i + 11) * (j + 31) * 17) % 531);
            return [
                {
                    fromKey: from.key,
                    toKey: to.key,
                    travelSeconds,
                    distanceMeters,
                },
            ];
        }),
    );
    return { nodes, legs, originKey, departureAt, maximumNodes: 28 };
}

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

const unsolved = fixture(12, false);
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
        const input = fixture(count, constrained);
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
