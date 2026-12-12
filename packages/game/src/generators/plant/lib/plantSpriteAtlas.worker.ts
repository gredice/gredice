import {
    bakePlantSprite,
    type PlantSpriteBake,
    type PlantSpriteBatch,
} from './plantSpriteAtlasRaster';

const scope = self as DedicatedWorkerGlobalScope;
scope.onmessage = ({ data }: MessageEvent<PlantSpriteBake[]>) => {
    const start = performance.now();
    const buffers: Transferable[] = [];
    const tiles = data.map((request) => {
        try {
            const tile = bakePlantSprite(request);
            if (tile) buffers.push(tile.pixels.buffer);
            return tile;
        } catch {
            // A malformed template can fall back without losing other crops.
            return null;
        }
    });
    scope.postMessage(
        {
            tiles,
            durationMs: performance.now() - start,
        } satisfies PlantSpriteBatch,
        buffers,
    );
};
