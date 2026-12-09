import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoxGeometry, Uint32BufferAttribute } from 'three';
import { createChunkMatrices } from '../../entities/chunkedMeshGeometry';
import { readChunkCompilerMetrics } from './chunkCompilerMetrics';
import { MeshCompiler, type MeshCompilerWorker } from './MeshCompiler';
import { compileMeshBufferSources } from './meshBuffers';
import type {
    MeshCompilerRequest,
    MeshCompilerResponse,
} from './meshCompiler.worker';

const transform = {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
} satisfies Parameters<typeof createChunkMatrices>[1];
function matrices(count: number) {
    return createChunkMatrices(
        Array.from({ length: count }, (_, i) => ({
            position: [i, 0, 0],
            rotation: 0,
        })),
        transform,
        1,
    );
}
class TestWorker implements MeshCompilerWorker {
    onmessage: MeshCompilerWorker['onmessage'] = null;
    onerror: MeshCompilerWorker['onerror'] = null;
    jobs: MeshCompilerRequest[] = [];
    terminated = false;
    postMessage(message: MeshCompilerRequest, transfer: Transferable[]) {
        this.jobs.push(structuredClone(message, { transfer }));
    }
    terminate() {
        this.terminated = true;
    }
    finish(index: number) {
        const job = this.jobs[index];
        assert.ok('sources' in job);
        this.onmessage?.(
            new MessageEvent<MeshCompilerResponse>('message', {
                data: {
                    id: job.id,
                    packet: compileMeshBufferSources(job.sources),
                    durationMs: 1,
                },
            }),
        );
    }
}

describe('mesh compiler ownership', () => {
    it('keeps morph and index-heavy work out of the small synchronous path', () => {
        for (const kind of ['morph', 'index']) {
            const source = new BoxGeometry();
            if (kind === 'morph')
                source.morphAttributes.position = Array.from(
                    { length: 120 },
                    () => source.getAttribute('position').clone(),
                );
            else
                source.setIndex(
                    new Uint32BufferAttribute(new Uint32Array(9000), 1),
                );
            const worker = new TestWorker();
            const compiler = new MeshCompiler(() => worker);
            let delivered = false;
            compiler.request(
                [{ geometry: source, matrices: matrices(1) }],
                () => {
                    delivered = true;
                },
            );
            assert.equal(delivered, false, kind);
            assert.equal(worker.jobs.length, 1, kind);
            compiler.dispose();
            source.dispose();
        }
    });

    it('compiles a small patch synchronously without constructing a worker', () => {
        const source = new BoxGeometry();
        const compiler = new MeshCompiler(() => {
            throw Error('unexpected worker');
        });
        let delivered = false;
        compiler.request(
            [{ geometry: source, matrices: matrices(1) }],
            (packet) => {
                delivered = Boolean(packet);
            },
        );
        assert.equal(delivered, true);
        compiler.dispose();
        source.dispose();
    });

    it('serializes large jobs, drops cancelled queued work, and ignores stale in-flight output', () => {
        const source = new BoxGeometry();
        const worker = new TestWorker();
        const compiler = new MeshCompiler(() => worker);
        const delivered: string[] = [];
        const cancelFirst = compiler.request(
            [{ geometry: source, matrices: matrices(100) }],
            () => delivered.push('old'),
        );
        const cancelQueued = compiler.request(
            [{ geometry: source, matrices: matrices(100) }],
            () => delivered.push('cancelled'),
        );
        compiler.request([{ geometry: source, matrices: matrices(100) }], () =>
            delivered.push('new'),
        );
        assert.equal(worker.jobs.length, 1);
        assert.ok(source.getAttribute('position').array.byteLength > 0);
        cancelFirst();
        cancelQueued();
        worker.finish(0);
        assert.equal(worker.jobs.length, 2);
        assert.deepEqual(delivered, []);
        worker.finish(1);
        assert.deepEqual(delivered, ['new']);
        compiler.dispose();
        assert.equal(worker.terminated, true);
        source.dispose();
    });

    it('uses the visible fallback if workers cannot start, and drops results after shutdown', () => {
        const source = new BoxGeometry();
        const compiler = new MeshCompiler(() => {
            throw Error('blocked worker');
        });
        let fallback = false;
        compiler.request(
            [{ geometry: source, matrices: matrices(100) }],
            (packet) => {
                fallback = packet === null;
            },
        );
        assert.equal(fallback, true);
        compiler.dispose();
        const worker = new TestWorker();
        const second = new MeshCompiler(() => worker);
        second.request([{ geometry: source, matrices: matrices(100) }], () =>
            assert.fail('late delivery'),
        );
        second.dispose();
        worker.finish(0);
        assert.equal(worker.terminated, true);
        source.dispose();
    });

    it('ignores a bootstrap error reported after the worker lease ends', () => {
        const source = new BoxGeometry();
        const worker = new TestWorker();
        const compiler = new MeshCompiler(() => worker);
        compiler.request([{ geometry: source, matrices: matrices(100) }], () =>
            assert.fail('late delivery'),
        );
        const reportError = worker.onerror;
        assert.ok(reportError);
        compiler.dispose();
        assert.equal(worker.onerror, null);
        assert.equal(worker.onmessage, null);

        const nextWorker = new TestWorker();
        const next = new MeshCompiler(() => nextWorker);
        let delivered = false;
        next.request([{ geometry: source, matrices: matrices(100) }], () => {
            delivered = true;
        });
        const before = readChunkCompilerMetrics();
        reportError(
            Object.assign(new Event('error'), {
                message: 'A cancelled worker import was aborted',
                filename: '',
                lineno: 0,
                colno: 0,
                error: null,
            }),
        );
        assert.equal(
            readChunkCompilerMetrics().workerFailures,
            before.workerFailures,
        );
        assert.equal(
            readChunkCompilerMetrics().pendingJobs,
            before.pendingJobs,
        );
        nextWorker.finish(0);
        assert.equal(delivered, true);
        next.dispose();
        source.dispose();
    });

    it('joins several source geometries into one packet in source order', () => {
        const box = new BoxGeometry();
        const other = new BoxGeometry(2, 2, 2);
        const compiler = new MeshCompiler(() => {
            throw Error('unexpected worker');
        });
        let vertexCount = 0;
        compiler.request(
            [
                { geometry: box, matrices: matrices(2) },
                { geometry: other, matrices: matrices(1) },
            ],
            (packet) => {
                const position = packet?.attributes.position;
                vertexCount = position
                    ? position.array.length / position.itemSize
                    : 0;
            },
        );
        assert.equal(
            vertexCount,
            box.getAttribute('position').count * 2 +
                other.getAttribute('position').count,
        );
        compiler.dispose();
        box.dispose();
        other.dispose();
    });
});
