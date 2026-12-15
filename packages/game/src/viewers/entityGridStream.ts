import type { GameAssetName } from '../data/models';
import { getRequiredBlockAssets } from '../scene/resources/gardenSceneManifest';
import type { Stack } from '../types/Stack';
import { EntityGridDecoder } from './entityGridDecoder';

/**
 * Only the all-blocks catalogue mounts every model family at once. Make the
 * scene scheduler the producer and let each renderer subscribe independently.
 * The editable garden and its occupancy index stay complete throughout.
 */
export class EntityGridStream {
    /** After the initial stream, material changes must never mask live parts. */
    initialModelsReady = false;
    private readonly distances = new Map<GameAssetName, number>();
    private readonly ready = new Set<GameAssetName>();
    private readonly pending = new Set<GameAssetName>();
    private readonly listeners = new Set<() => void>();
    private frame?: Promise<void>;

    constructor(
        stacks: readonly Stack[],
        private readonly nextFrame: (callback: () => void) => void = (
            callback,
        ) => requestAnimationFrame(callback),
    ) {
        for (const { position, blocks } of stacks) {
            for (const block of blocks) {
                // The Advent pine adds its own string lights outside the lamp
                // budget. Load it in the first batch, before warming other shaders.
                const distance =
                    block.name === 'PineAdvent' ? -1 : position.lengthSq();
                for (const asset of getRequiredBlockAssets(block.name)) {
                    this.distances.set(
                        asset,
                        Math.min(
                            distance,
                            this.distances.get(asset) ?? Infinity,
                        ),
                    );
                }
            }
        }
    }

    createDecoder() {
        return new EntityGridDecoder();
    }

    compare = (a: GameAssetName, b: GameAssetName) =>
        (this.distances.get(a) ?? Infinity) -
        (this.distances.get(b) ?? Infinity);

    has = (asset: GameAssetName) => this.ready.has(asset);

    canMount(name: string) {
        return getRequiredBlockAssets(name).every(this.has);
    }

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    // Keep a scheduler slot until the next paint, even on a warm cache.
    // Completions in one frame share one notification and React commit.
    release(asset: GameAssetName) {
        this.pending.add(asset);
        this.frame ??= new Promise<void>((resolve) => {
            this.nextFrame(() => {
                this.frame = undefined;
                for (const name of this.pending) this.ready.add(name);
                this.pending.clear();
                for (const listener of this.listeners) listener();
                resolve();
            });
        });
        return this.frame;
    }
}
