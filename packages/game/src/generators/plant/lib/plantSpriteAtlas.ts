import {
    isWebGpuRenderer,
    type SceneRenderer,
} from '../../../scene/sceneRenderer';
import { resolveGeneratedPlantTemplateVariant } from './generatedPlantTemplates';
import {
    MAX_PLANT_GENERATION,
    type PlantDefinition,
} from './plant-definition-types';
import type {
    PlantSpriteBake,
    PlantSpriteBatch,
} from './plantSpriteAtlasRaster';
import { createPlantSpriteSheet } from './plantSpriteAtlasUploads';

export interface PlantSpriteRequest {
    definition: PlantDefinition;
    seed: string;
    generation: number;
    flowerGrowth: number;
    fruitGrowth: number;
    showFlowers?: boolean;
    showProduce?: boolean;
    /** Eye around the plant, atan2(x, z), and elevation above the horizon, in radians. */
    azimuth?: number;
    elevation?: number;
}

export interface PlantSpriteTile {
    /** Lower-left corner and side in UV coordinates. */
    u: number;
    v: number;
    uvSize: number;
    /** Projected offset from the root and square side before instance scale. */
    centerX: number;
    centerY: number;
    extent: number;
}

export interface PlantSpriteLease {
    readonly tile: PlantSpriteTile | null;
    release(): void;
}

const GRID = 12;
const CAPACITY = GRID * GRID;
const TILE_SIZE = 64;
const WIDTH = TILE_SIZE * GRID;
const BATCH_SIZE = 16;
const AZIMUTH_STEP = Math.PI / 4;
const DEFAULT_ELEVATION = Math.atan(Math.SQRT1_2);

export function getPlantSpriteView(
    azimuth = -3 * AZIMUTH_STEP,
    elevation = DEFAULT_ELEVATION,
) {
    // The four isometric views land exactly on sector centres. Continuous
    // motion must not allocate a new tile on every camera frame.
    const sector = Math.round(azimuth / AZIMUTH_STEP);
    return {
        azimuth: (((sector % 8) + 8) % 8) * AZIMUTH_STEP,
        elevation:
            elevation < 0.3
                ? 0
                : elevation > 1.1
                  ? Math.PI / 2
                  : DEFAULT_ELEVATION,
    };
}

function normalizeRequest(request: PlantSpriteRequest): PlantSpriteBake {
    const {
        definition,
        seed,
        generation,
        showFlowers = true,
        showProduce = true,
    } = request;
    return {
        definition,
        generation: Math.max(0, Math.min(MAX_PLANT_GENERATION, generation)),
        variant: resolveGeneratedPlantTemplateVariant(seed),
        flowerGrowth: showFlowers ? request.flowerGrowth : 0,
        fruitGrowth: showProduce ? request.fruitGrowth : 0,
        ...getPlantSpriteView(request.azimuth, request.elevation),
        size: TILE_SIZE,
    };
}

function launchWorker(
    receive: (result: PlantSpriteBatch) => void,
    failed: () => void,
) {
    const worker = new Worker(
        new URL('./plantSpriteAtlas.worker.ts', import.meta.url),
        { type: 'module' },
    );
    worker.onmessage = ({ data }: MessageEvent<PlantSpriteBatch>) =>
        receive(data);
    worker.onerror = worker.onmessageerror = failed;
    return {
        bake(requests: PlantSpriteBake[]) {
            worker.postMessage(requests);
        },
        dispose() {
            worker.terminate();
        },
    };
}

interface Entry {
    key: string;
    template: string;
    request: PlantSpriteBake;
    slot: number;
    tile: PlantSpriteTile | null;
    previous?: { tile: PlantSpriteTile; view: PlantSpriteBake };
    listeners: Set<{ notify: () => void }>;
    failed: boolean;
}

function coordinates(slot: number) {
    return {
        u: (slot % GRID) / GRID,
        v: Math.floor(slot / GRID) / GRID,
        uvSize: 1 / GRID,
    };
}

function pixelOffset(slot: number, row: number) {
    return (
        ((Math.floor(slot / GRID) * TILE_SIZE + row) * WIDTH +
            (slot % GRID) * TILE_SIZE) *
        4
    );
}

export type PlantSpriteAtlas = ReturnType<typeof createPlantSpriteAtlas>;

/**
 * Owned by one scene. Pin tiles while visible, reuse their slots in LRU
 * order when the garden changes, and leave clumps in place on a cache miss.
 * Only one batch can be in flight, so rapid camera changes cannot build up
 * an unbounded queue of old requests.
 */
export function createPlantSpriteAtlas(launch = launchWorker) {
    let sheet: ReturnType<typeof createPlantSpriteSheet> | null = null;
    const definitions = new WeakMap<PlantDefinition, number>();
    const entries = new Map<string, Entry>();
    let definitionId = 0;
    let worker: ReturnType<typeof launch> | null = null;
    let inFlight: Entry[] = [];
    let scheduled = false;
    let unavailable = false;
    let baked = 0;
    let bakeMs = 0;

    function disableWorker() {
        worker?.dispose();
        worker = null;
        unavailable = true;
        inFlight = [];
    }

    function receive({ tiles, durationMs }: PlantSpriteBatch) {
        const listeners = new Set<() => void>();
        bakeMs += durationMs;
        for (const [index, entry] of inFlight.entries()) {
            if (entries.get(entry.key) !== entry) continue;
            const tile = tiles[index];
            if (!tile) {
                entry.failed = true;
                continue;
            }
            sheet ??= createPlantSpriteSheet(GRID, TILE_SIZE);
            for (let row = 0; row < TILE_SIZE; row++) {
                const offset = row * TILE_SIZE * 4;
                sheet.pixels.set(
                    tile.pixels.subarray(offset, offset + TILE_SIZE * 4),
                    pixelOffset(entry.slot, row),
                );
            }
            sheet.changed(entry.slot);
            entry.tile = {
                ...coordinates(entry.slot),
                centerX: tile.centerX,
                centerY: tile.centerY,
                extent: tile.extent,
            };
            entry.previous = undefined;
            baked++;
            for (const { notify } of entry.listeners) listeners.add(notify);
        }
        inFlight = [];
        for (const notify of listeners) notify();
        pump();
    }

    function pump() {
        scheduled = false;
        if (unavailable || inFlight.length) return;
        for (const entry of entries.values()) {
            if (!entry.tile && !entry.failed && entry.listeners.size)
                inFlight.push(entry);
            if (inFlight.length === BATCH_SIZE) break;
        }
        if (!inFlight.length) return;
        try {
            if (!worker) {
                const current = launch(
                    (result) => {
                        if (worker === current) receive(result);
                    },
                    () => {
                        if (worker === current) disableWorker();
                    },
                );
                worker = current;
            }
            worker.bake(inFlight.map((entry) => entry.request));
        } catch {
            // Browsers without worker support keep the existing clump fallback.
            disableWorker();
        }
    }

    function oldestUnused() {
        for (const entry of entries.values()) {
            if (!entry.listeners.size) return entry;
        }
    }

    // Keep a recognizable silhouette during a rotation. Compare only views
    // of this exact template, preferring the most recent on equal angles.
    function nearestView(template: string, spec: PlantSpriteBake) {
        let nearest:
            | { entry: Entry; tile: PlantSpriteTile; view: PlantSpriteBake }
            | undefined;
        let best = -Infinity;
        for (const entry of entries.values()) {
            if (entry.template !== template) continue;
            const tile = entry.tile ?? entry.previous?.tile;
            if (!tile) continue;
            const view = entry.previous?.view ?? entry.request;
            const score =
                Math.sin(view.elevation) * Math.sin(spec.elevation) +
                Math.cos(view.elevation) *
                    Math.cos(spec.elevation) *
                    Math.cos(view.azimuth - spec.azimuth);
            if (score < best) continue;
            best = score;
            nearest = { entry, tile, view };
        }
        return nearest;
    }

    // Give each in-flight view its own slot. Pinning the old view too
    // would starve new crops in a full garden. No copy is needed if we
    // reclaim that same slot from a released view.
    function copyView(
        previous: NonNullable<ReturnType<typeof nearestView>>,
        slot: number,
    ) {
        const { entry, view, tile } = previous;
        if (sheet && entry.slot !== slot) {
            for (let row = 0; row < TILE_SIZE; row++) {
                const from = pixelOffset(entry.slot, row);
                sheet.pixels.copyWithin(
                    pixelOffset(slot, row),
                    from,
                    from + TILE_SIZE * 4,
                );
            }
            sheet.changed(slot);
        }
        return { tile: { ...tile, ...coordinates(slot) }, view };
    }

    function spriteKey(id: number, spec: PlantSpriteBake) {
        const template = [
            id,
            spec.variant,
            spec.generation,
            spec.flowerGrowth,
            spec.fruitGrowth,
        ].join('/');
        const key = `${template}/${spec.azimuth}/${spec.elevation}`;
        return { template, key };
    }

    // Render can use a warm tile without pinning a slot or changing LRU
    // order. The layout effect checks its identity after acquiring a lease.
    function peek(request: PlantSpriteRequest) {
        const id = definitions.get(request.definition);
        if (id === undefined) return null;
        const { key } = spriteKey(id, normalizeRequest(request));
        const entry = entries.get(key);
        return entry?.tile ?? entry?.previous?.tile ?? null;
    }

    function acquire(
        request: PlantSpriteRequest,
        onReady: () => void,
        cachedOnly = false,
    ): PlantSpriteLease {
        const spec = normalizeRequest(request);
        let id = definitions.get(spec.definition);
        if (id === undefined) {
            id = definitionId++;
            definitions.set(spec.definition, id);
        }
        const { template, key } = spriteKey(id, spec);
        let entry = entries.get(key);
        // Keep already visible crops while their 3D meshes load. Starting
        // new bakes here would compete with generation of those same meshes.
        if (cachedOnly && !entry) return { tile: null, release: () => {} };
        if (entry) {
            entries.delete(key);
        } else {
            const previous = nearestView(template, spec);
            let slot = entries.size;
            if (slot === CAPACITY) {
                const evicted =
                    previous && !previous.entry.listeners.size
                        ? previous.entry
                        : oldestUnused();
                if (!evicted) return { tile: null, release: () => {} };
                entries.delete(evicted.key);
                slot = evicted.slot;
            }
            entry = {
                key,
                template,
                slot,
                tile: null,
                previous: previous ? copyView(previous, slot) : undefined,
                listeners: new Set(),
                request: spec,
                failed: false,
            };
        }
        entries.set(key, entry);
        const listener = { notify: onReady };
        entry.listeners.add(listener);
        if (!entry.tile && !scheduled && !unavailable && !inFlight.length) {
            scheduled = true;
            queueMicrotask(pump);
        }
        return {
            get tile() {
                return entry.listeners.has(listener)
                    ? (entry.tile ?? entry.previous?.tile ?? null)
                    : null;
            },
            release() {
                entry.listeners.delete(listener);
            },
        };
    }

    return {
        get texture() {
            sheet ??= createPlantSpriteSheet(GRID, TILE_SIZE);
            return sheet.texture;
        },
        flushUploads(renderer: SceneRenderer) {
            sheet?.flushUploads(isWebGpuRenderer(renderer) ? null : renderer);
        },
        acquire,
        peek,
        getStats() {
            let active = 0,
                ready = 0,
                stale = 0,
                queued = 0,
                failed = 0;
            for (const entry of entries.values()) {
                if (entry.listeners.size) active++;
                if (entry.previous && entry.listeners.size) stale++;
                if (entry.tile) ready++;
                else if (entry.failed || unavailable) failed++;
                else if (entry.listeners.size) queued++;
            }
            return {
                active,
                stale,
                ready,
                queued,
                failed,
                capacity: CAPACITY,
                baked,
                bakeMs,
            };
        },
        /**
         * Stops the worker and frees the GPU copy of the sheet. Next.js also
         * runs this when it hides the page a player leaves, so the finished
         * tiles stay and the plants look the same when the player returns.
         */
        dispose() {
            worker?.dispose();
            worker = null;
            unavailable = false;
            inFlight = [];
            for (const entry of entries.values()) {
                entry.listeners.clear();
                entry.failed = false;
            }
            // Materials can still reference this texture. Three uploads the
            // whole sheet again when one of them is drawn.
            sheet?.dispose();
        },
    };
}
