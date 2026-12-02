import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
    type DeliveryRouteGraphNode,
    DeliveryRouteGraphPlanningError,
    type SolveDeliveryRouteGraphInput,
    solveDeliveryRouteGraph,
} from './deliveryRouteGraph';
import { solveDeliveryRouteGraphWithGo } from './deliveryRouteGraphGo';

function fixture(count: number): SolveDeliveryRouteGraphInput {
    const originKey = 'pickup:test';
    const nodes = Array.from(
        { length: count },
        (_, index): DeliveryRouteGraphNode => {
            const base = { latitude: 0, longitude: 0, serviceSeconds: 0 };
            return index === 0
                ? { ...base, key: originKey, kind: 'pickup' }
                : {
                      ...base,
                      key: `customer:${index}`,
                      kind: 'customer',
                      requiredPickupKey: originKey,
                  };
        },
    );
    const legs = nodes.flatMap((from) =>
        nodes.flatMap((to) =>
            from.key === to.key
                ? []
                : [
                      {
                          fromKey: from.key,
                          toKey: to.key,
                          travelSeconds: 1,
                          distanceMeters: 1,
                      },
                  ],
        ),
    );
    return {
        originKey,
        nodes,
        legs,
        departureAt: new Date('2026-07-15T08:00:00Z'),
    };
}

function configureWorker(context: TestContext) {
    const values = {
        GREDICE_DELIVERY_GO: '1',
        GREDICE_DELIVERY_GO_ORIGIN: 'http://127.0.0.1:39141',
        GREDICE_DELIVERY_GO_SECRET: 'test-secret-with-at-least-32-characters',
    };
    for (const [key, value] of Object.entries(values)) {
        const previous = process.env[key];
        process.env[key] = value;
        context.after(() => {
            if (previous === undefined) delete process.env[key];
            else process.env[key] = previous;
        });
    }
}

test('retains the TypeScript path below the measured crossover', async (context) => {
    configureWorker(context);
    const worker = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({}),
    );
    const input = fixture(8);
    assert.deepEqual(
        await solveDeliveryRouteGraphWithGo(input),
        solveDeliveryRouteGraph(input),
    );
    assert.equal(worker.mock.callCount(), 0);
});

test('rejects invalid native orders and falls back on a worker outage', async (context) => {
    configureWorker(context);
    const worker = context.mock.method(globalThis, 'fetch', async () => {
        throw new Error('test worker outage');
    });
    const input = fixture(12);
    const expected = solveDeliveryRouteGraph(input);
    assert.deepEqual(await solveDeliveryRouteGraphWithGo(input), expected);
    worker.mock.mockImplementation(async () =>
        Response.json({
            status: 'ordered',
            order: Array.from({ length: input.nodes.length }, () => 0),
        }),
    );
    assert.deepEqual(await solveDeliveryRouteGraphWithGo(input), expected);
    assert.equal(worker.mock.callCount(), 2);
});

test('preserves the localized domain error returned by an eligible native search', async (context) => {
    configureWorker(context);
    const worker = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({
            status: 'disconnected',
            nodeIndex: 0,
        }),
    );
    await assert.rejects(solveDeliveryRouteGraphWithGo(fixture(12)), {
        name: DeliveryRouteGraphPlanningError.name,
        code: 'route-infeasible',
        nodeKey: 'customer:1',
    });
    assert.equal(worker.mock.callCount(), 1);
});
