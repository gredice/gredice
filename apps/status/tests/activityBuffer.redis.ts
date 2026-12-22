import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
    acknowledgeActivityScript,
    createActivityBuffer,
    enqueueActivityScript,
} from '../lib/live/activityBuffer';
import {
    activityDelivery,
    activityDeliveryChunks,
    FLUSH_BATCH_SIZE,
} from '../lib/live/activityDelivery';

async function bufferFixture(t: TestContext, prefix: string) {
    const container = execFileSync(
        'docker',
        ['run', '--rm', '--detach', 'redis:7-alpine'],
        { encoding: 'utf8' },
    ).trim();
    t.after(() =>
        execFileSync('docker', ['rm', '--force', container], {
            stdio: 'ignore',
        }),
    );
    const cli = (...args: (string | number)[]) =>
        execFileSync(
            'docker',
            ['exec', container, 'redis-cli', ...args.map(String)],
            { encoding: 'utf8' },
        );
    const redis = (command: (string | number)[]): unknown =>
        JSON.parse(cli('--json', ...command));
    function commandCounts() {
        const stats = cli('--raw', 'INFO', 'commandstats');
        const counts = new Map<string, number>();
        for (const [, name, calls] of stats.matchAll(
            /^cmdstat_(\w+):calls=(\d+)/gm,
        ))
            counts.set(name, Number(calls));
        return (name: string) => counts.get(name) ?? 0;
    }
    for (let attempt = 0; ; attempt += 1) {
        try {
            assert.equal(redis(['PING']), 'PONG');
            break;
        } catch {
            assert.ok(attempt < 10);
            await setTimeout(100);
        }
    }
    const buffer = createActivityBuffer(
        { url: 'https://local-buffer.invalid', token: 'test', prefix },
        async (_input, init) => {
            assert.equal(typeof init?.body, 'string');
            const command: unknown = JSON.parse(String(init?.body));
            assert.ok(Array.isArray(command));
            assert.ok(
                command.every(
                    (argument) =>
                        typeof argument === 'string' ||
                        typeof argument === 'number',
                ),
            );
            return Response.json({ result: redis(command) });
        },
    );
    return { buffer, redis, commandCounts };
}

test('durable buffer scripts preserve concurrent replay, capacity, age, and worker ownership', async (t) => {
    const { buffer, redis } = await bufferFixture(t, 'test');
    const event = {
        source: 'vercel',
        type: 'vercel.function',
        occurredAt: new Date(),
        eventCount: 1,
    } satisfies Parameters<typeof activityDelivery>[2][number];
    const first = activityDelivery('vercel', 'delivery', [event]);
    assert.deepEqual(
        (
            await Promise.all([buffer.enqueue(first), buffer.enqueue(first)])
        ).sort(),
        ['buffered', 'duplicate'],
    );
    const normalized = activityDelivery('vercel', 'normalized', [event]);
    assert.equal(await buffer.enqueue(normalized, first.id), 'duplicate');
    assert.equal(redis(['HLEN', 'test:pending']), 1);
    assert.equal(redis(['TTL', 'test:pending']), -1);
    const batch = await buffer.read('worker-1');
    assert.equal(batch.status, 'ready');
    assert.deepEqual(batch.deliveries, [first]);
    assert.equal((await buffer.read('worker-2')).status, 'busy');
    await assert.rejects(buffer.acknowledge('worker-2', [first.id]));
    assert.equal(redis(['HLEN', 'test:pending']), 1);
    await buffer.release('worker-2');
    assert.equal(redis(['GET', 'test:flush']), 'worker-1');
    await buffer.release('worker-1');
    assert.equal((await buffer.read('worker-2')).status, 'ready');
    await buffer.acknowledge('worker-2', [first.id]);
    assert.equal((await buffer.read('worker-2')).status, 'empty');
    assert.equal(redis(['HLEN', 'test:pending']), 0);
    assert.equal(redis(['ZCARD', 'test:order']), 0);

    const received = Date.parse(first.receivedAt);
    assert.deepEqual(await buffer.pressure(received), {
        pending: 0,
        oldestAgeMs: 0,
    });
    const [persistedPulse] = await buffer.recent(received);
    assert.equal(persistedPulse?.id, first.events[0]?.id);
    assert.equal(persistedPulse?.eventCount, 1);
    // The ACK marker also fences cross-store replay through a cutover,
    // even if intake assigns GitHub a new occurrence minute.
    const later = new Date(received + 3_600_000);
    const replay = activityDelivery(
        'vercel',
        'delivery',
        [{ ...event, occurredAt: later }],
        later,
    );
    assert.equal(await buffer.enqueue(replay), 'duplicate');
    assert.equal(await buffer.enqueue(normalized, first.id), 'duplicate');
    assert.deepEqual(await buffer.recent(later.getTime()), [persistedPulse]);
    assert.equal((await buffer.read('worker-2')).status, 'empty');
    await buffer.release('worker-2');
    const distinct = activityDelivery('vercel', 'separate-delivery', [event]);
    await buffer.enqueue(distinct);
    assert.equal((await buffer.recent(received))[0]?.eventCount, 2);
    assert.deepEqual(
        await buffer.recent(received + 3 * 3_600_000 + 60_000),
        [],
    );
    const pressure = await buffer.pressure(
        Date.parse(distinct.receivedAt) + 60_000,
    );
    assert.deepEqual(pressure, { pending: 1, oldestAgeMs: 60_000 });
    await buffer.read('worker-3');
    await buffer.acknowledge('worker-3', [distinct.id]);
    await buffer.release('worker-3');

    const enqueueWithLimits = (
        id: string,
        receivedAt: number,
        maxSize: number,
        maxAge: number,
    ) =>
        redis([
            'EVAL',
            enqueueActivityScript,
            2,
            'bounded:pending',
            'bounded:order',
            id,
            '{}',
            receivedAt,
            maxSize,
            maxAge,
        ]);
    assert.equal(enqueueWithLimits('one', 1000, 2, 100), 'buffered');
    assert.equal(enqueueWithLimits('two', 1099, 2, 100), 'buffered');
    assert.equal(enqueueWithLimits('three', 1099, 2, 100), 'full');
    assert.equal(enqueueWithLimits('one', 9999, 2, 100), 'duplicate');
    assert.equal(enqueueWithLimits('three', 1100, 3, 100), 'stale');
    assert.equal(redis(['HLEN', 'bounded:pending']), 2);
    assert.equal(redis(['ZCARD', 'bounded:order']), 2);
    // A crashed worker leaves immutable work, and lease expiry allows recovery.
    const queued = activityDelivery('vercel', 'after-crash', [event]);
    await buffer.enqueue(queued);
    await buffer.read('crashed');
    redis(['DEL', 'test:flush']);
    assert.deepEqual((await buffer.read('replacement')).deliveries, [queued]);
});

test('full batches preserve order, lease ownership and all replay markers with bounded Redis calls', async (t) => {
    const { buffer, redis, commandCounts } = await bufferFixture(t, 'batch');
    const start = Date.now();
    const queued = Array.from({ length: FLUSH_BATCH_SIZE + 1 }, (_, i) =>
        activityDelivery('vercel', String(i), [], new Date(start + i)),
    );
    const alternate = activityDelivery('vercel', 'sha1=0', []);
    for (const [i, delivery] of queued.entries()) {
        const variant = activityDelivery('vercel', `sha1=${i}`, []);
        assert.equal(await buffer.enqueue(delivery, variant.id), 'buffered');
    }
    const admission = commandCounts();
    assert.equal(admission('hmget'), queued.length);
    assert.equal(admission('exists'), queued.length);

    const batch = queued.slice(0, FLUSH_BATCH_SIZE);
    const ids = batch.map(({ id }) => id);
    const markers = ids.map((id) => `batch:live-seen:${id}`);
    // Pending deliveries must still block both signature forms without markers.
    redis(['DEL', ...markers]);
    assert.equal(await buffer.enqueue(alternate, ids[0]), 'duplicate');
    assert.equal(await buffer.enqueue(batch[0], alternate.id), 'duplicate');

    // A missing middle payload must fail the whole read, never truncate it.
    const missing = batch[1];
    redis(['HDEL', 'batch:pending', missing.id]);
    await assert.rejects(buffer.read('original'));
    redis(['HSET', 'batch:pending', missing.id, JSON.stringify(missing)]);
    assert.deepEqual((await buffer.read('original')).deliveries, batch);
    // Omit the second marker key to force an error after the first SET.
    // Lua does not roll back earlier writes. Both deliveries must survive.
    assert.throws(() =>
        redis([
            'EVAL',
            acknowledgeActivityScript,
            4,
            'batch:pending',
            'batch:order',
            'batch:flush',
            markers[0],
            'original',
            ids[0],
            ids[1],
        ]),
    );
    assert.equal(redis(['EXISTS', markers[0]]), 1);
    redis(['DEL', 'batch:flush']);

    const before = commandCounts();
    assert.deepEqual((await buffer.read('replacement')).deliveries, batch);
    await assert.rejects(buffer.acknowledge('original', ids), /lease expired/);
    assert.equal(redis(['HLEN', 'batch:pending']), queued.length);
    await buffer.acknowledge('replacement', ids);
    const after = commandCounts();
    assert.equal(after('hget'), before('hget'));
    for (const name of ['hmget', 'hdel', 'zrem'])
        assert.equal(after(name) - before(name), 1, name);

    const next = queued[FLUSH_BATCH_SIZE];
    assert.deepEqual(redis(['HKEYS', 'batch:pending']), [next.id]);
    assert.deepEqual(redis(['ZRANGE', 'batch:order', 0, -1]), [next.id]);
    assert.deepEqual((await buffer.read('replacement')).deliveries, [next]);
    const ttls = redis([
        'EVAL',
        "local t={} for i,k in ipairs(KEYS) do t[i]=redis.call('TTL',k) end return t",
        markers.length,
        ...markers,
    ]);
    assert.ok(Array.isArray(ttls) && ttls.length === batch.length);
    for (const ttl of ttls) assert.ok(ttl > 604740 && ttl <= 604800);
    assert.equal(await buffer.enqueue(alternate, ids[0]), 'duplicate');
    assert.equal(await buffer.enqueue(batch[0], alternate.id), 'duplicate');
});

test('admission cursors let large retries progress after a flushed prefix under bounded capacity', async (t) => {
    const { buffer, redis } = await bufferFixture(t, 'cursor');
    const events: Parameters<typeof activityDelivery>[2] = Array.from(
        { length: 500 },
        (_, i) => ({
            source: 'vercel',
            type: 'vercel.function',
            occurredAt: new Date(Date.UTC(2026, 9, 2, 0, i)),
            eventCount: 1,
        }),
    );
    const chunks = activityDeliveryChunks('vercel', 'large-race', events);
    assert.equal(chunks.length, 5);
    // Other admitted work occupies all but two slots; it has no order entry in this fixture.
    redis([
        'EVAL',
        "for i=1,2046 do redis.call('HSET',KEYS[1], 'fixture-'..i, '{}') end return 1",
        1,
        'cursor:pending',
    ]);
    const persisted = new Map<string, (typeof chunks)[number]>();
    let attempts = 0;
    for (; attempts < 3; attempts++) {
        let blocked = false;
        for (const chunk of chunks) {
            if ((await buffer.enqueue(chunk)) === 'full') {
                blocked = true;
                break;
            }
        }
        const batch = await buffer.read('worker');
        for (const delivery of batch.deliveries)
            persisted.set(delivery.id, delivery);
        await buffer.acknowledge(
            'worker',
            batch.deliveries.map((delivery) => delivery.id),
        );
        await buffer.release('worker');
        if (!blocked) break;
    }
    assert.equal(attempts, 2);
    assert.equal(persisted.size, 5);
    assert.equal(
        Array.from(persisted.values()).flatMap((delivery) => delivery.events)
            .length,
        500,
    );
    const parentId = chunks[0]?.admission?.parentId;
    assert.ok(parentId);
    assert.equal(redis(['GET', `cursor:admission:${parentId}`]), '4');
    assert.ok(Number(redis(['TTL', `cursor:admission:${parentId}`])) > 0);
    assert.equal(await buffer.enqueue(chunks[0]), 'duplicate');
    assert.equal(redis(['HLEN', 'cursor:pending']), 2046);
});
