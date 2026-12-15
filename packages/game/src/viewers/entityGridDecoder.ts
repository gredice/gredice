import { LoaderUtils } from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { unpackGridModel } from './entityGridModel';
import type { GridDecodeResponse } from './entityGridModel.worker';

/** One worker shared by the grid's bounded in-flight requests. */
export class EntityGridDecoder {
    private worker?: Worker;
    private unavailable = false;
    private sequence = 0;
    private readonly pending = new Map<
        number,
        (result: GridDecodeResponse['result'] | null) => void
    >();

    load = async (url: string, loader: GLTFLoader) => {
        if (this.unavailable || typeof Worker === 'undefined')
            return loader.loadAsync(url);
        const response = await fetch(url);
        if (!response.ok)
            throw new Error(`Model load failed (${response.status}): ${url}`);
        const result = await this.decode(await response.arrayBuffer());
        // A terminated worker can no longer return ownership of the bytes.
        if (!result) return loader.loadAsync(url);
        if (result instanceof ArrayBuffer) {
            return loader.parseAsync(
                result,
                LoaderUtils.extractUrlBase(response.url),
            );
        }
        return { scene: result, scenes: [result], animations: [] };
    };

    private async decode(bytes: ArrayBuffer) {
        if (this.unavailable) return bytes;
        try {
            this.worker ??= this.createWorker();
            const worker = this.worker;
            const id = this.sequence++;
            const result = await new Promise<
                GridDecodeResponse['result'] | null
            >((resolve) => {
                const timeout = setTimeout(this.stop, 15_000);
                this.pending.set(id, (value) => {
                    clearTimeout(timeout);
                    this.pending.delete(id);
                    resolve(value);
                });
                worker.postMessage({ id, bytes }, [bytes]);
            });
            return result instanceof ArrayBuffer || !result
                ? result
                : unpackGridModel(result);
        } catch {
            this.stop();
            return bytes.byteLength ? bytes : null;
        }
    }

    private createWorker() {
        const worker = new Worker(
            new URL('./entityGridModel.worker.ts', import.meta.url),
            {
                type: 'module',
                name: 'entity-grid',
            },
        );
        worker.onmessage = ({ data }: MessageEvent<GridDecodeResponse>) =>
            this.pending.get(data.id)?.(data.result);
        worker.onerror = worker.onmessageerror = this.stop;
        return worker;
    }

    stop = () => {
        this.unavailable = true;
        this.worker?.terminate();
        this.worker = undefined;
        for (const resolve of this.pending.values()) resolve(null);
    };
}
