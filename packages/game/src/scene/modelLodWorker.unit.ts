import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SphereGeometry } from 'three';
import { getModelLodGeometries } from './modelLodGeometries';
import type { ModelLodSource, ModelLodTopology } from './modelLodTopology';

test('a late reply cannot overwrite a disposed source and worker failure leaves the queue usable', async (t) => {
    const sent = Promise.withResolvers<{
        input: ModelLodSource;
        worker: DetailWorker;
    }>();
    let posts = 0;
    let stopped = 0;
    class DetailWorker {
        onmessage?: (event: MessageEvent<ModelLodTopology>) => void;
        onerror?: () => void;

        postMessage(input: ModelLodSource, transfer: ArrayBuffer[]) {
            const copy = structuredClone(input, { transfer });
            if (++posts === 1) {
                sent.resolve({ input: copy, worker: this });
                return;
            }
            this.onerror?.();
        }

        terminate() {
            stopped++;
        }
    }
    for (const [key, value] of Object.entries({
        document: {},
        Worker: DetailWorker,
    })) {
        const original = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, value });
        t.after(() => {
            if (original) Object.defineProperty(globalThis, key, original);
            else Reflect.deleteProperty(globalThis, key);
        });
    }

    const source = new SphereGeometry(1, 32, 24);
    const original = source.index?.array.slice();
    const pending = getModelLodGeometries(source);
    const queued = new SphereGeometry();
    const next = getModelLodGeometries(queued);
    const { input, worker } = await sent.promise;
    assert.equal(posts, 1);
    assert.deepEqual(
        input.geometry.attributes.position.array,
        source.attributes.position.array,
    );
    assert.deepEqual(source.index?.array, original);
    source.dispose();
    const replacement = getModelLodGeometries(source);
    worker.onmessage?.(
        new MessageEvent<ModelLodTopology>('message', {
            data: [{ index: new Uint16Array([0, 1, 2]), counts: [] }, null],
        }),
    );
    assert.deepEqual(await pending, [source, source, source]);
    assert.deepEqual(await next, [queued, queued, queued]);
    assert.deepEqual(await replacement, [source, source, source]);
    assert.equal(getModelLodGeometries(source), replacement);
    assert.equal(posts, 2);
    assert.equal(stopped, 1);
    source.dispose();
    queued.dispose();
});
