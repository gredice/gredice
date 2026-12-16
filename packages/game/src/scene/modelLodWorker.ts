import type { BufferGeometry } from 'three';
import {
    meshBufferTransferables,
    packMeshGeometry,
} from './compiler/meshBuffers';
import {
    type ModelLodBudget,
    type ModelLodSource,
    type ModelLodTopology,
    simplifyModelTopology,
} from './modelLodTopology';

let worker: Worker | undefined;
let unavailable = false;
const workerIdleMs = 15_000;
const workerTimeoutMs = 30_000;
let retire: ReturnType<typeof setTimeout> | undefined;

function stop() {
    worker?.terminate();
    worker = undefined;
}

/**
 * Called only by the serialized geometry queue. Keep the WASM heap off the
 * render thread and let it go once the initial set of models has settled.
 */
export async function requestModelLodTopology(
    source: BufferGeometry,
    budget?: ModelLodBudget,
): Promise<ModelLodTopology | null> {
    if (typeof document === 'undefined') {
        // Geometry tools also use the same simplifier outside the browser.
        const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
        if (!MeshoptSimplifier.supported) return null;
        await MeshoptSimplifier.ready;
        return simplifyModelTopology(source, MeshoptSimplifier, budget);
    }
    if (unavailable || typeof Worker === 'undefined') return null;
    clearTimeout(retire);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
        worker ??= new Worker(
            new URL('./modelLod.worker.ts', import.meta.url),
            { type: 'module', name: 'model-lod' },
        );
        const target = worker;
        // The scene and its shadow pass may still be reading every one of
        // these attributes. Transfer only copies, never the source arrays.
        const geometry = packMeshGeometry(source);
        const message: ModelLodSource = {
            geometry,
            groups: source.groups,
            budget,
        };
        return await new Promise<ModelLodTopology | null>((resolve, reject) => {
            timeout = setTimeout(reject, workerTimeoutMs);
            target.onmessage = ({
                data,
            }: MessageEvent<ModelLodTopology | null>) => resolve(data);
            target.onerror = target.onmessageerror = () => reject();
            target.postMessage(message, meshBufferTransferables(geometry));
        });
    } catch {
        // Do not turn a blocked worker or WASM failure into a forced
        // main-thread reduction while the camera is moving.
        unavailable = true;
        stop();
        return null;
    } finally {
        clearTimeout(timeout);
        if (worker) {
            worker.onmessage = worker.onerror = worker.onmessageerror = null;
            retire = setTimeout(stop, workerIdleMs);
        }
    }
}
