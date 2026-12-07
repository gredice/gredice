import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
    PathfindingRequest,
    PathfindingResponse,
} from './pathfinding.worker';
import { requestPathfinding } from './pathfindingClient';

test('route requests wait for idle time, prioritize interaction, and ignore stale results', async () => {
    const idleCallbacks = new Map<number, () => void>();
    const sent: PathfindingRequest[] = [];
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

        postMessage(request: PathfindingRequest) {
            sent.push(request);
        }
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
        answer({ id: 1, output: path });
        assert.equal(idleCallbacks.size, 0);
        answer({ id: 3, output: path });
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
        answer({ id: 1, output: path });
        assert.deepEqual(await background, path);
    } finally {
        Reflect.deleteProperty(globalThis, 'window');
        Reflect.deleteProperty(globalThis, 'Worker');
    }
});
