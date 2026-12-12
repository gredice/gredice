import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeliveryArriveCommand } from './deliveryActionQueue';
import { sendDeliveryAction } from './deliveryActionTransport';
import { fetchDeliveryHandoffManifest } from './deliveryHandoffManifest';
import {
    deliverySyncTimeoutMs,
    fetchDeliverySyncJson,
} from './deliverySyncRequest';

test('a stalled queued write becomes retryable and keeps the original operation for replay', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const command = createDeliveryArriveCommand({
        operationId: 'offline-arrival',
        runId: 'run-test',
        stopId: 7,
        expectedRouteRevision: 4,
    });
    const bodies: unknown[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (_path: string, init: RequestInit) => {
            bodies.push(init.body);
            const signal = init.signal;
            assert.ok(signal);
            if (bodies.length === 1) {
                return new Promise<Response>((_, reject) => {
                    signal.addEventListener('abort', () =>
                        reject(signal.reason),
                    );
                });
            }
            return Response.json({
                clientOperationId: command.operationId,
                replayed: true,
                result: {
                    kind: 'arrive',
                    targetStopId: 7,
                    affectedStopIds: [7],
                    routeRevision: 5,
                    runCompleted: false,
                    reroutePending: false,
                },
            });
        },
    );
    const pending = sendDeliveryAction(command);
    t.mock.timers.tick(deliverySyncTimeoutMs);
    assert.deepEqual(await pending, {
        status: 'retryable-failure',
        code: 'timeout',
    });
    assert.equal((await sendDeliveryAction(command)).status, 'exact-duplicate');
    assert.equal(bodies.length, 2);
    assert.equal(bodies[1], bodies[0]);
});

test('the sync deadline covers a stalled response body after headers', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const result = fetchDeliveryHandoffManifest({
        runId: 'run-test',
        targetStopId: 7,
        fetcher: async (_path, init) => {
            const signal = init?.signal;
            assert.ok(signal);
            return new Response(
                new ReadableStream({
                    start(controller) {
                        signal.addEventListener('abort', () =>
                            controller.error(signal.reason),
                        );
                    },
                }),
            );
        },
    });
    await Promise.resolve();
    t.mock.timers.tick(deliverySyncTimeoutMs);
    assert.deepEqual(await result, {
        status: 'retryable-failure',
        code: 'timeout',
    });
});

test('dashboard cancellation still aborts an in-flight sync before its deadline', async () => {
    const controller = new AbortController();
    const result = fetchDeliverySyncJson(
        '/api/dashboard',
        { signal: controller.signal },
        async (_path, init) => {
            const signal = init?.signal;
            assert.ok(signal);
            return new Promise<Response>((_, reject) => {
                signal.addEventListener('abort', () => reject(signal.reason));
            });
        },
    );
    controller.abort();
    await assert.rejects(result, { name: 'AbortError' });
});
