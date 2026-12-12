import {
    Box2,
    DataTexture,
    LinearFilter,
    SRGBColorSpace,
    type WebGLRenderer,
} from 'three';

/**
 * Keep the whole sheet in CPU memory for first draw and context recovery.
 * Subsequent WebGL uploads use one rectangle per changed tile row at most.
 * Three's texture update ranges would issue a separate call per pixel row.
 */
export function createPlantSpriteSheet(grid: number, tileSize: number) {
    const width = grid * tileSize;
    const pixels = new Uint8Array(width * width * 4);
    const texture = new DataTexture(pixels, width, width);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.name = 'GeneratedPlantSpriteAtlas';

    let source: DataTexture | undefined;
    let state: 'empty' | 'pending' | 'resident' = 'empty';
    const rows: (Box2 | undefined)[] = [];
    texture.onUpdate = () => {
        state = 'resident';
        rows.length = 0;
    };

    function uploadAll() {
        rows.length = 0;
        state = 'pending';
        texture.needsUpdate = true;
    }

    function changed(slot: number) {
        if (state === 'empty') uploadAll();
        if (state !== 'resident') return;
        const row = Math.floor(slot / grid);
        const x = (slot % grid) * tileSize;
        rows[row] ??= new Box2();
        const box = rows[row];
        box.min.set(Math.min(box.min.x, x), row * tileSize);
        box.max.set(Math.max(box.max.x, x + tileSize), (row + 1) * tileSize);
    }

    function flushUploads(
        gl: Pick<WebGLRenderer, 'copyTextureToTexture'> | null,
    ) {
        if (!rows.length) return;
        // WebGPU copies from another GPU texture. Prefer its normal upload
        // over allocating and updating a second full atlas.
        if (!gl) return uploadAll();

        const regions: Box2[] = [];
        let area = 0;
        for (const row of rows) {
            if (!row) continue;
            area += (row.max.x - row.min.x) * tileSize;
            const prior = regions.at(-1);
            if (
                prior &&
                prior.max.y === row.min.y &&
                prior.min.x === row.min.x &&
                prior.max.x === row.max.x
            ) {
                prior.max.y = row.max.y;
            } else {
                regions.push(row);
            }
        }
        rows.length = 0;
        // A broad refresh is cheaper as one upload than many wide strips.
        if (area >= width * width * 0.75) return uploadAll();
        // The source is a CPU-only view over the same pixels. Never bind it
        // to a material or initialize it as a second GPU texture.
        source ??= new DataTexture(pixels, width, width);
        try {
            for (const box of regions) {
                gl.copyTextureToTexture(source, texture, box, box.min);
            }
        } catch {
            // A partial copy cannot leave stale texels after the next draw.
            uploadAll();
        }
    }

    return {
        texture,
        pixels,
        changed,
        flushUploads,
        dispose() {
            rows.length = 0;
            state = 'empty';
            source?.dispose();
            texture.dispose();
        },
    };
}
