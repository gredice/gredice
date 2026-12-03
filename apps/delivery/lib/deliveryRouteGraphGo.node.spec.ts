import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { GET as benchmarkRoute } from '../app/api/internal/route-graph-benchmark/route';
import {
    type DeliveryRouteGraphNode,
    DeliveryRouteGraphPlanningError,
    type SolveDeliveryRouteGraphInput,
    solveDeliveryRouteGraph,
} from './deliveryRouteGraph';
import { deliveryRouteGraphBenchmarkFixture } from './deliveryRouteGraphBenchmarkFixture';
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

function withCustomerDeadline(
    input: SolveDeliveryRouteGraphInput,
): SolveDeliveryRouteGraphInput {
    return {
        ...input,
        nodes: input.nodes.map((node) =>
            node.key === 'customer:1'
                ? {
                      ...node,
                      windowEndAt: new Date(
                          input.departureAt.getTime() + 60_000,
                      ),
                  }
                : node,
        ),
    };
}

function configureWorker(
    context: TestContext,
    overrides: Record<string, string | undefined> = {},
) {
    const values = {
        GREDICE_DELIVERY_GO: '1',
        GREDICE_DELIVERY_GO_ORIGIN: 'http://127.0.0.1:39141',
        GREDICE_DELIVERY_GO_SECRET: 'test-secret-with-at-least-32-characters',
        ...overrides,
    };
    for (const [key, value] of Object.entries(values)) {
        const previous = process.env[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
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

test('requires complete window-free graphs at the lower native crossover', async (context) => {
    configureWorker(context);
    const worker = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({}),
    );
    const complete = fixture(12);
    const incomplete = { ...complete, legs: complete.legs.slice(1) };
    for (const input of [withCustomerDeadline(complete), incomplete]) {
        assert.deepEqual(
            await solveDeliveryRouteGraphWithGo(input),
            solveDeliveryRouteGraph(input),
        );
    }
    assert.equal(worker.mock.callCount(), 0);
    await solveDeliveryRouteGraphWithGo(complete);
    assert.equal(worker.mock.callCount(), 1);
});

test('uses Go for larger windowed graphs at the measured density', async (context) => {
    configureWorker(context);
    const worker = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({}),
    );
    const complete = withCustomerDeadline(fixture(16));
    const legs = complete.legs.filter((_, index) => index % 10 !== 0);
    assert.equal(legs.length, complete.legs.length * 0.9);
    await solveDeliveryRouteGraphWithGo({ ...complete, legs });
    assert.equal(worker.mock.callCount(), 1);

    await solveDeliveryRouteGraphWithGo({ ...complete, legs: legs.slice(1) });
    assert.equal(worker.mock.callCount(), 1);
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

test('scopes the Preview token to the immutable self deployment', async (context) => {
    configureWorker(context, {
        GREDICE_DELIVERY_GO_ORIGIN: undefined,
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'delivery-example.vercel.app',
        VERCEL_OIDC_TOKEN: 'test-vercel-oidc-token',
    });
    const worker = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({}),
    );
    const input = fixture(12);
    await solveDeliveryRouteGraphWithGo(input);
    const [selfUrl, selfInit] = worker.mock.calls[0].arguments;
    assert.ok(selfUrl instanceof URL && selfInit);
    assert.equal(selfUrl.hostname, 'delivery-example.vercel.app');
    assert.equal(
        new Headers(selfInit.headers).get('x-vercel-trusted-oidc-idp-token'),
        'test-vercel-oidc-token',
    );

    process.env.GREDICE_DELIVERY_GO_ORIGIN = 'https://other.example.com';
    await solveDeliveryRouteGraphWithGo(input);
    const [otherUrl, otherInit] = worker.mock.calls[1].arguments;
    assert.ok(otherUrl instanceof URL && otherInit);
    assert.equal(otherUrl.hostname, 'other.example.com');
    assert.equal(
        new Headers(otherInit.headers).get('x-vercel-trusted-oidc-idp-token'),
        null,
    );
});

test('the Preview benchmark requires bearer auth and a successful native result', async (context) => {
    configureWorker(context, {
        VERCEL_ENV: 'production',
        GREDICE_DELIVERY_PRODUCTION_VERIFY_UNTIL: undefined,
        GREDICE_DELIVERY_PRODUCTION_VERIFY_TOKEN: undefined,
    });
    function request(engine: 'go' | 'typescript', authorized: boolean) {
        return new Request(
            `https://test.example.com/api/internal/route-graph-benchmark?engine=${engine}&nodes=8&shape=dense`,
            {
                headers: authorized
                    ? {
                          Authorization: `Bearer ${process.env.GREDICE_DELIVERY_GO_SECRET}`,
                      }
                    : {},
            },
        );
    }
    assert.equal(
        (await benchmarkRoute(request('typescript', true))).status,
        404,
    );
    process.env.VERCEL_ENV = 'preview';
    assert.equal(
        (await benchmarkRoute(request('typescript', false))).status,
        401,
    );
    const typescript = await benchmarkRoute(request('typescript', true));
    assert.equal(typescript.status, 200);
    assert.match(
        typescript.headers.get('server-timing') ?? '',
        /route-graph;dur=/,
    );
    assert.equal((await typescript.json()).engine, 'typescript');

    const worker = context.mock.method(
        globalThis,
        'fetch',
        async () => new Response(null, { status: 503 }),
    );
    assert.equal((await benchmarkRoute(request('go', true))).status, 503);
    assert.equal(worker.mock.callCount(), 1);
});

test('production verification is time-limited, independently authenticated, and uses the ordinary solver selection', async (context) => {
    const verifier = 'verification-token-with-at-least-32-characters';
    const future = new Date(Date.now() + 30 * 60_000).toISOString();
    configureWorker(context, {
        VERCEL_ENV: 'production',
        GREDICE_DELIVERY_PRODUCTION_VERIFY_UNTIL: future,
        GREDICE_DELIVERY_PRODUCTION_VERIFY_TOKEN: verifier,
    });
    function probe(
        engine: 'auto' | 'go' | 'typescript',
        nodes = 12,
        token = verifier,
    ) {
        return benchmarkRoute(
            new Request(
                `https://test.example.com/api/internal/route-graph-benchmark?engine=${engine}&nodes=${nodes}&shape=dense`,
                { headers: { Authorization: `Bearer ${token}` } },
            ),
        );
    }

    assert.equal(
        (await probe('auto', 12, process.env.GREDICE_DELIVERY_GO_SECRET))
            .status,
        404,
    );
    process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_TOKEN =
        process.env.GREDICE_DELIVERY_GO_SECRET;
    assert.equal(
        (await probe('auto', 12, process.env.GREDICE_DELIVERY_GO_SECRET))
            .status,
        404,
    );
    process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_TOKEN = verifier;
    process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_UNTIL = new Date(
        Date.now() - 1_000,
    ).toISOString();
    assert.equal((await probe('auto')).status, 404);
    process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_UNTIL = new Date(
        Date.now() + 3 * 60 * 60_000,
    ).toISOString();
    assert.equal((await probe('auto')).status, 404);
    process.env.GREDICE_DELIVERY_PRODUCTION_VERIFY_UNTIL = future;
    assert.equal((await probe('go')).status, 400);
    assert.equal((await probe('auto', 27)).status, 400);

    const input = deliveryRouteGraphBenchmarkFixture(12, false);
    const reference = solveDeliveryRouteGraph(input);
    const sortedKeys = input.nodes
        .map((node) => node.key)
        .sort((first, second) => first.localeCompare(second));
    const order = reference.visits.map(({ node }) =>
        sortedKeys.indexOf(node.key),
    );
    const worker = context.mock.method(globalThis, 'fetch', async () =>
        Response.json({ status: 'ordered', order }),
    );
    const baseline = await probe('typescript');
    assert.equal(baseline.status, 200);
    const baselineBody = await baseline.json();
    const native = await probe('auto');
    assert.equal(native.status, 200);
    const nativeBody = await native.json();
    assert.equal(nativeBody.selectedEngine, 'go');
    assert.equal(nativeBody.digest, baselineBody.digest);
    assert.equal(worker.mock.callCount(), 1);

    const applicationLog = context.mock.method(console, 'info', () => {});
    await solveDeliveryRouteGraphWithGo(input, 'reroute');
    const [message, fields] = applicationLog.mock.calls[0].arguments;
    assert.equal(message, 'Delivery route graph solved with Go');
    assert.deepEqual(Object.keys(fields), ['flow', 'nodes', 'durationMs']);
    assert.equal(fields.flow, 'reroute');
    assert.equal(fields.nodes, 12);

    worker.mock.mockImplementation(
        async () => new Response(null, { status: 503 }),
    );
    const fallback = await probe('auto');
    assert.equal(fallback.status, 200);
    const fallbackBody = await fallback.json();
    assert.equal(fallbackBody.selectedEngine, 'typescript');
    assert.equal(fallbackBody.digest, baselineBody.digest);
});
