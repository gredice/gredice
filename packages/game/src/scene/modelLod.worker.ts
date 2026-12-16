import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { unpackMeshGeometry } from './compiler/meshBuffers';
import {
    type ModelLodSource,
    type ModelLodTopology,
    simplifyModelTopology,
} from './modelLodTopology';

declare const self: {
    onmessage: ((event: MessageEvent<ModelLodSource>) => void) | null;
    postMessage: (
        result: ModelLodTopology | null,
        transfer: Transferable[],
    ) => void;
};

self.onmessage = async ({ data }) => {
    try {
        if (!MeshoptSimplifier.supported) {
            self.postMessage(null, []);
            return;
        }
        await MeshoptSimplifier.ready;
        const source = unpackMeshGeometry(data.geometry);
        source.groups = data.groups;
        const result = simplifyModelTopology(
            source,
            MeshoptSimplifier,
            data.budget,
        );
        const transfer: Transferable[] = [];
        for (const level of result) {
            if (level && level.index.buffer instanceof ArrayBuffer)
                transfer.push(level.index.buffer);
        }
        self.postMessage(result, transfer);
    } catch {
        // A single unsuitable mesh must not block the rest of the queue.
        self.postMessage(null, []);
    }
};
