import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { meshBufferTransferables } from '../scene/compiler/meshBuffers';
import { type GridModel, packGridModel } from './entityGridModel';

export type GridDecodeRequest = { id: number; bytes: ArrayBuffer };
export type GridDecodeResponse = {
    id: number;
    result: GridModel | ArrayBuffer;
};

declare const self: {
    onmessage: (event: MessageEvent<GridDecodeRequest>) => void;
    postMessage: (
        response: GridDecodeResponse,
        transfer: Transferable[],
    ) => void;
};

// Skinning, textures and animations depend on the complete loader state.
// Send those bytes back to the normal decoder before creating any resources.
const loader = new GLTFLoader().register((parser) => ({
    name: 'grid-static-models',
    beforeRoot() {
        const { images, skins, animations, extensionsRequired, scenes } =
            parser.json;
        if (
            images ||
            skins ||
            animations ||
            extensionsRequired ||
            scenes?.length !== 1
        ) {
            throw new Error('Requires full GLTF loader');
        }
        return null;
    },
}));

self.onmessage = async ({ data: { id, bytes } }) => {
    try {
        const gltf = await loader.parseAsync(bytes, '');
        const result = packGridModel(gltf.scene);
        const transfer = new Set(
            [...result.geometry.values()].flatMap(meshBufferTransferables),
        );
        self.postMessage({ id, result }, [...transfer]);
    } catch {
        self.postMessage({ id, result: bytes }, [bytes]);
    }
};
