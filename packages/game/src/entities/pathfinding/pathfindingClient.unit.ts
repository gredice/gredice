import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
    PathfindingResponse,
    PathfindingWorkerMessage,
} from './pathfinding.worker';
import {
    requestPathfinding,
    requestPathfindingResult,
} from './pathfindingClient';

test('the worker queue prioritizes interactions and cancels outdated habitat jobs', async () => {
    const idleCallbacks = new Map<number, () => void>();
    const sent: PathfindingWorkerMessage[] = [];
    let constructed = false;
    let answer: (data: PathfindingResponse) => void = () =>
        assert.fail('Worker has not started');

    class TestWorker {
        onmessage?: (event: { data: PathfindingResponse }) => void;

        constructor() {
            constructed = true;
            answer = (data) => {
                this.onmessage?.({ data });
            };
        }

        postMessage(request: PathfindingWorkerMessage) {
            sent.push(request);
        }

        terminate() {}
    }

    let idleId = 0;
    Object.assign(globalThis, {
        Worker: TestWorker,
        window: {
            requestIdleCallback(callback: () => void) {
                idleCallbacks.set(++idleId, callback);
                return idleId;
            },
            cancelIdleCallback(id: number) {
                idleCallbacks.delete(id);
            },
        },
    });

    try {
        const input = {
            blockedCells: [],
            surfaces: [],
            from: { x: 0, y: 0, z: 0 },
            to: { x: 1, y: 0, z: 0 },
        };
        const path = {
            blockedCellCount: 0,
            distance: 1,
            points: [input.from, input.to],
            startCell: input.from,
            status: 'direct' as const,
            targetCell: input.to,
            visitedCellCount: 0,
        };
        const background = requestPathfinding(
            'cat',
            input,
            new AbortController().signal,
        );
        const cancelled = new AbortController();
        const obsolete = requestPathfinding('cat', input, cancelled.signal);
        cancelled.abort();
        assert.equal(await obsolete, undefined);
        assert.equal(constructed, false);
        assert.equal(idleCallbacks.size, 1);

        const interaction = requestPathfinding(
            'cat',
            input,
            new AbortController().signal,
            'interaction',
        );
        assert.equal(idleCallbacks.size, 0);
        await new Promise((resolve) => setTimeout(resolve, 0));
        assert.deepEqual(
            sent.map(({ id }) => id),
            [3],
        );
        answer({ id: 1, status: 'completed', output: path });
        assert.equal(idleCallbacks.size, 0);
        answer({ id: 3, status: 'completed', output: path });
        assert.deepEqual(await interaction, path);
        assert.equal(idleCallbacks.size, 1);

        const idle = idleCallbacks.values().next().value;
        assert.ok(idle);
        idleCallbacks.clear();
        idle();
        assert.deepEqual(
            sent.map(({ id }) => id),
            [3, 1],
        );
        answer({ id: 1, status: 'completed', output: path });
        assert.deepEqual(await background, path);

        const controller = new AbortController();
        const habitat = requestPathfindingResult(
            'squirrelHabitats',
            { blockData: null, gardenSeed: 'test', stacks: [] },
            controller.signal,
        );
        const habitatIdle = idleCallbacks.values().next().value;
        assert.ok(habitatIdle);
        idleCallbacks.clear();
        habitatIdle();
        const habitatRequest = sent.at(-1);
        assert.ok(habitatRequest && 'operation' in habitatRequest);
        assert.equal(habitatRequest.operation, 'squirrelHabitats');

        const click = requestPathfindingResult(
            'cat',
            input,
            new AbortController().signal,
            'interaction',
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
        const clickRequest = sent.at(-1);
        assert.ok(clickRequest && 'operation' in clickRequest);
        assert.equal(clickRequest.operation, 'cat');
        controller.abort();
        assert.deepEqual(sent.at(-1), { id: habitatRequest.id, cancel: true });
        assert.deepEqual(await habitat, { status: 'canceled' });
        answer({
            id: clickRequest.id,
            status: 'completed',
            output: path,
        });
        assert.deepEqual(await click, { status: 'completed', output: path });
        answer({ id: habitatRequest.id, status: 'canceled' });

        const squirrelTerrain = {
            blockedCells: [],
            surfaces: [{ x: 0, y: 0, z: 0, kind: 'ground' as const }],
        };
        async function sendSquirrel(terrain: typeof squirrelTerrain) {
            const route = requestPathfindingResult(
                'squirrelToCandidate',
                { ...terrain, candidates: [input.to], from: input.from },
                new AbortController().signal,
                'interaction',
            );
            await new Promise((resolve) => setTimeout(resolve, 0));
            const request = sent.at(-1);
            assert.ok(request && 'squirrelTerrain' in request);
            assert.deepEqual(request.input, {
                candidates: [input.to],
                from: input.from,
            });
            answer({ id: request.id, status: 'completed', output: null });
            assert.deepEqual(await route, {
                status: 'completed',
                output: null,
            });
            return request.squirrelTerrain;
        }
        assert.deepEqual(await sendSquirrel(squirrelTerrain), squirrelTerrain);
        assert.equal(await sendSquirrel(squirrelTerrain), 'retained');
        const newTerrain = { ...squirrelTerrain, surfaces: [] };
        assert.deepEqual(await sendSquirrel(newTerrain), newTerrain);

        const unavailable = requestPathfindingResult(
            'cat',
            input,
            new AbortController().signal,
            'interaction',
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
        const unavailableRequest = sent.at(-1);
        assert.ok(unavailableRequest);
        answer({ id: unavailableRequest.id, status: 'unavailable' });
        assert.deepEqual(await unavailable, {
            status: 'unavailable',
            retryInMs: 5000,
        });
    } finally {
        Reflect.deleteProperty(globalThis, 'window');
        Reflect.deleteProperty(globalThis, 'Worker');
    }
});
