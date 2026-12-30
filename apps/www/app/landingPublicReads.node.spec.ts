import assert from 'node:assert/strict';
import test, { mock, type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { getPlantStatistics } from './getPlantStatistics';
import { getOutletOffers } from './outlet/outletData';

const statistics = {
    totalPlants: 8,
    totalPlantSorts: 17,
    totalPlantedPlants: 92,
};
const storage = {
    async plants() {
        return { hit: false, statistics };
    },
    async outlet(_options: { signal: AbortSignal }): Promise<{ id: number }[]> {
        return [{ id: 2 }];
    },
};
mock.module('@gredice/storage', {
    exports: {
        getPublicPlantStatistics: () => storage.plants(),
        getPublicOutletOfferList: (options: { signal: AbortSignal }) =>
            storage.outlet(options),
    },
});

function challenge(status = 403) {
    return new Response('private response', {
        status,
        headers: {
            'content-type': 'text/html; charset=utf-8',
            'x-vercel-id': 'fra1::request-id',
            'x-vercel-mitigated': 'challenge',
            'x-vercel-challenge-token': 'private-token',
            'set-cookie': 'private-cookie',
        },
    });
}

function setup(t: TestContext, respond: (url: URL) => Response) {
    const requests: { url: URL; init?: RequestInit }[] = [];
    const fetchMock: typeof fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        requests.push({ url, init });
        return respond(url);
    };
    t.mock.method(globalThis, 'fetch', fetchMock);
    const warnings = t.mock.method(console, 'warn', () => {});
    const errors = t.mock.method(console, 'error', () => {});
    const plants = t.mock.method(storage, 'plants');
    const outlet = t.mock.method(storage, 'outlet');
    return { requests, warnings, errors, plants, outlet };
}

test('normal public reads use the API, following outlet cursors within one deadline', async (t) => {
    const { requests, plants, outlet } = setup(t, (url) => {
        if (url.pathname === '/api/data/statistics/plants')
            return Response.json(statistics);
        return Response.json(
            url.searchParams.has('cursor')
                ? { items: [{ id: 2 }], nextCursor: null }
                : { items: [{ id: 1 }], nextCursor: 'next' },
        );
    });
    assert.deepEqual(await getPlantStatistics(), statistics);
    assert.deepEqual(await getOutletOffers(), [{ id: 1 }, { id: 2 }]);
    assert.deepEqual(
        requests.map(({ url }) => url.pathname + url.search),
        [
            '/api/data/statistics/plants',
            '/api/outlet/offers',
            '/api/outlet/offers?cursor=next',
        ],
    );
    assert.ok(requests[1].init?.signal);
    assert.equal(requests[1].init.signal, requests[2].init?.signal);
    assert.equal(plants.mock.callCount() + outlet.mock.callCount(), 0);
});

for (const status of [403, 429]) {
    test(`recovers both public reads from confirmed ${status} challenges without credentials or retries`, async (t) => {
        const responses = [challenge(status), challenge(status)];
        const { requests, warnings, errors, plants, outlet } = setup(
            t,
            () => responses[requests.length - 1],
        );
        assert.deepEqual(
            await Promise.all([getPlantStatistics(), getOutletOffers()]),
            [statistics, [{ id: 2 }]],
        );
        assert.equal(requests.length, 2);
        for (const { init } of requests) {
            assert.equal(init?.cache, 'no-store');
            assert.ok(init.signal);
            assert.deepEqual([...new Headers(init.headers)], []);
        }
        assert.equal(plants.mock.callCount(), 1);
        assert.equal(outlet.mock.callCount(), 1);
        assert.deepEqual(outlet.mock.calls[0].arguments[0], {
            signal: requests[1].init?.signal,
        });
        assert.ok(responses.every((response) => !response.bodyUsed));
        assert.equal(errors.mock.callCount(), 0);
        assert.equal(warnings.mock.callCount(), 2);
        for (const call of warnings.mock.calls) {
            assert.partialDeepStrictEqual(call.arguments[1], {
                status,
                apiMitigation: 'challenge',
                apiRequestId: 'fra1::request-id',
            });
        }
        assert.doesNotMatch(JSON.stringify(warnings.mock.calls), /private/u);
    });
}

test('one confirmed challenge cannot authorize a different rejected read', async (t) => {
    const { plants, outlet } = setup(t, (url) =>
        url.pathname === '/api/data/statistics/plants'
            ? challenge()
            : Response.json({ error: 'Forbidden' }, { status: 403 }),
    );
    assert.deepEqual(
        await Promise.all([getPlantStatistics(), getOutletOffers()]),
        [statistics, []],
    );
    assert.equal(plants.mock.callCount(), 1);
    assert.equal(outlet.mock.callCount(), 0);
});

test('network and JSON failures do not use storage or expose response contents', async (t) => {
    const { plants, outlet, errors } = setup(t, (url) => {
        if (url.pathname === '/api/data/statistics/plants') {
            throw new Error('private network error');
        }
        return new Response('private malformed JSON');
    });
    assert.equal(await getPlantStatistics(), null);
    assert.deepEqual(await getOutletOffers(), []);
    assert.equal(plants.mock.callCount() + outlet.mock.callCount(), 0);
    assert.doesNotMatch(JSON.stringify(errors.mock.calls), /private/u);
});

test('a later outlet challenge replaces all pages and never replays recovered stock', async (t) => {
    const { requests, outlet } = setup(t, (url) =>
        url.searchParams.has('cursor')
            ? challenge()
            : Response.json({ items: [{ id: 1 }], nextCursor: 'next' }),
    );
    assert.deepEqual(await getOutletOffers(), [{ id: 2 }]);
    outlet.mock.mockImplementation(async () => []);
    assert.deepEqual(await getOutletOffers(), []);
    assert.equal(outlet.mock.callCount(), 2);
    assert.equal(requests.length, 4);
});

test('both reads fail closed for denials, handler responses and ambiguous failures', async (t) => {
    let response: Response;
    const { requests, warnings, errors, plants, outlet } = setup(
        t,
        () => response,
    );
    const redirected = challenge();
    t.mock.getter(redirected, 'redirected', () => true);
    const rejections = [
        new Response('private rejection', {
            status: 403,
            headers: { 'content-type': 'text/html' },
        }),
        challenge(401),
        challenge(503),
        redirected,
    ];
    for (const [name, value] of [
        ['x-vercel-mitigated', 'deny'],
        ['x-vercel-error', 'TRUSTED_SOURCES_ENVIRONMENT_MISMATCH'],
        ['x-vercel-error', 'private-unrecognized-error'],
        ['www-authenticate', 'Basic realm="private"'],
        ['x-gredice-featured-trace', 'private-trace'],
        ['server-timing', 'private-timing'],
        ['content-type', 'application/json'],
    ]) {
        const rejection = challenge();
        rejection.headers.set(name, value);
        rejections.push(rejection);
    }
    for (response of rejections) {
        assert.equal(await getPlantStatistics(), null);
        assert.deepEqual(await getOutletOffers(), []);
        assert.equal(response.bodyUsed, false);
    }
    assert.equal(requests.length, rejections.length * 2);
    assert.equal(plants.mock.callCount() + outlet.mock.callCount(), 0);
    assert.equal(warnings.mock.callCount(), 0);
    assert.equal(errors.mock.callCount(), requests.length);
    assert.partialDeepStrictEqual(errors.mock.calls[0].arguments[1], {
        status: 403,
        apiMitigation: null,
        apiContentType: 'text/html',
        phase: 'api',
    });
    assert.doesNotMatch(JSON.stringify(errors.mock.calls), /private/u);
});

test('failed storage reads keep the empty sections and log only safe diagnostics', async (t) => {
    const { errors, warnings, plants, outlet } = setup(t, () => challenge());
    const fail = async () => {
        throw new Error('private storage connection');
    };
    plants.mock.mockImplementation(fail);
    outlet.mock.mockImplementation(fail);
    assert.equal(await getPlantStatistics(), null);
    assert.deepEqual(await getOutletOffers(), []);
    assert.equal(warnings.mock.callCount(), 0);
    assert.equal(errors.mock.callCount(), 2);
    for (const call of errors.mock.calls) {
        assert.partialDeepStrictEqual(call.arguments[1], {
            phase: 'storage-fallback',
            status: 403,
            errorName: 'Error',
            timedOut: false,
        });
    }
    assert.doesNotMatch(JSON.stringify(errors.mock.calls), /private/u);
});

test('a slow fallback shares the API deadline and handles a late rejection', async (t) => {
    const controller = new AbortController();
    const timeout = t.mock.method(
        AbortSignal,
        'timeout',
        () => controller.signal,
    );
    const pending = Promise.withResolvers<never>();
    const started = Promise.withResolvers<void>();
    const { requests, errors, outlet } = setup(t, () => challenge());
    outlet.mock.mockImplementation(() => {
        started.resolve();
        return pending.promise;
    });
    const result = getOutletOffers();
    await started.promise;
    assert.equal(requests[0].init?.signal, controller.signal);
    assert.deepEqual(
        timeout.mock.calls.map((call) => call.arguments),
        [[3000]],
    );
    controller.abort();
    assert.deepEqual(await result, []);
    assert.partialDeepStrictEqual(errors.mock.calls[0].arguments[1], {
        phase: 'storage-fallback',
        timedOut: true,
    });
    pending.reject(new Error('private late failure'));
    await setImmediate();
    assert.equal(
        errors.mock.calls.filter(
            (call) => call.arguments[0] === 'Failed to fetch outlet offers',
        ).length,
        1,
    );
});
