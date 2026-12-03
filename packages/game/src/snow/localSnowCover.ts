import type { IUniform } from 'three';

/**
 * Local snow cover (GAME_ART.md "Weather > Snow"): snow that lies on one
 * part of the garden whatever the weather, today around the magic snow
 * block. Every snow surface takes the larger of the weather's cover and the
 * local cover at its own place in the world, so a local patch and a snowy
 * day blend into one surface.
 *
 * Two things draw it. Flat ground (blocks, rim lips and verges) draws it in
 * its own material (`scene/weatherSurfaceMaterial.ts`), which can mix a
 * see-through dusting over the ground per pixel: that is the soft fade past
 * the patch. Everything else draws it with its snow overlay
 * (`snow/snowShader.ts`), which shows snow only where it stands proud of the
 * surface, so props wear a cap near the patch and a thinning dusting on
 * their tops through the fade.
 */
export const localSnowCoverStyle = {
    /**
     * Tiles past the edge of an area where its cover ends. The cover never
     * ends at a line: it thins, then fades (the two values below).
     */
    fadeTiles: 3,
    /**
     * Tiles past the edge over which the snow thins from its full depth to
     * a dusting. From there to `fadeTiles` the dusting fades out.
     */
    thinTiles: 1,
    /**
     * The snow amount of that dusting: what a path needs for a dusting that
     * is just opaque (the end of `snowCoverRules.ramp`). Below it the cover
     * is see-through and lies almost flat, as snow that is setting in does,
     * so the fade shows no raised edge.
     */
    dustingAmount: 0.12,
    /**
     * Below this amount the ground takes local cover on every face that
     * looks up, bevels included, as a dusting does. A layer this thin is
     * shallower than a tile's bevel, so the rule for deep snow (down to the
     * snow's depth below the top) would leave the tile joints bare.
     */
    thinBelow: 0.6,
    /**
     * Areas that take cover at once. Further areas get none until one of
     * these goes (`LocalSnowCoverField.droppedAreaCount`, shown in the
     * profile metadata).
     */
    capacity: 8,
    /**
     * Room the shaders keep for areas that are melting away, on top of
     * `capacity`, so a full field can still let one go without a pop.
     */
    meltingCapacity: 4,
    /**
     * How fast an area's cover and rectangle follow their targets, as the
     * weather cover does (`MathUtils.damp`): about a second to settle in,
     * grow with its patch or melt away.
     */
    dampingSpeed: 3,
    /** Below this difference a value has arrived at its target. */
    settleThreshold: 0.001,
    /**
     * A surface this far from an area's fade still mounts its snow: half a
     * tile for the block itself and half for what overhangs it.
     */
    reachMargin: 1,
} as const;

/** Areas the uniforms hold: the live ones and those melting away. */
const uniformCapacity =
    localSnowCoverStyle.capacity + localSnowCoverStyle.meltingCapacity;

/** A rectangle of full cover on the ground plane, in world units. */
export type LocalSnowCoverRect = {
    /** Centre. */
    x: number;
    z: number;
    halfWidth: number;
    halfDepth: number;
};

/** One area of local snow cover; `key` keeps it the same area as it changes. */
export type LocalSnowCoverArea = LocalSnowCoverRect & { key: string };

/** Distance from a point to a rectangle; 0 inside it. */
export function localSnowCoverDistance(
    rect: LocalSnowCoverRect,
    x: number,
    z: number,
) {
    const outsideX = Math.max(0, Math.abs(x - rect.x) - rect.halfWidth);
    const outsideZ = Math.max(0, Math.abs(z - rect.z) - rect.halfDepth);
    return Math.hypot(outsideX, outsideZ);
}

/**
 * The snow amount of one area at a point, before a surface's coverage
 * multiplier (the CPU twin of `grediceLocalSnowCover` in the shaders): full
 * inside, thinning to `dustingAmount` over `thinTiles` outside, then fading
 * to nothing at `fadeTiles`, with round corners.
 */
export function resolveLocalSnowCover(
    rect: LocalSnowCoverRect,
    x: number,
    z: number,
) {
    const { dustingAmount, fadeTiles, thinTiles } = localSnowCoverStyle;
    const outside = localSnowCoverDistance(rect, x, z);
    if (outside < thinTiles) {
        return 1 + (dustingAmount - 1) * (outside / thinTiles);
    }
    return (
        dustingAmount *
        Math.min(
            1,
            Math.max(0, 1 - (outside - thinTiles) / (fadeTiles - thinTiles)),
        )
    );
}

/**
 * Whether any area's cover can show on a surface standing at a point: the
 * point is within the fade of an area, plus `reachMargin` for the surface's
 * own size. Snow geometry mounts only where this holds, so a local patch
 * costs nothing in the rest of the garden.
 */
export function localSnowCoverReaches(
    rects: readonly LocalSnowCoverRect[],
    x: number,
    z: number,
) {
    const reach =
        localSnowCoverStyle.fadeTiles + localSnowCoverStyle.reachMargin;
    return rects.some((rect) => localSnowCoverDistance(rect, x, z) < reach);
}

/**
 * The keys of the chunks that local snow cover can show on: those with an
 * instance it reaches (`localSnowCoverReaches`). The cover's depth changes
 * from tile to tile, so the ground there keeps its authored tiles instead
 * of being merged into larger faces (`greedyBlockGeometry.ts`).
 */
export function localSnowCoverChunkKeys(
    rects: readonly LocalSnowCoverRect[],
    chunks: readonly {
        key: string;
        instances: readonly { position: readonly [number, number, number] }[];
    }[],
) {
    if (!rects.length) return [];
    return chunks
        .filter((chunk) =>
            chunk.instances.some(({ position }) =>
                localSnowCoverReaches(rects, position[0], position[2]),
            ),
        )
        .map((chunk) => chunk.key);
}

/**
 * Whether something standing at a point can wear local snow: it is in an
 * area or within the tiles over which the cover fades out (plus half a tile
 * for its own size). Its snow does not move with it, so a plant that wears
 * any holds still, as under weather snow.
 */
export function localSnowCoverCaps(
    rects: readonly LocalSnowCoverRect[],
    x: number,
    z: number,
) {
    const reach = localSnowCoverStyle.fadeTiles + 0.5;
    return rects.some((rect) => localSnowCoverDistance(rect, x, z) < reach);
}

/** The uniforms every snow material shares; one set per scene. */
export type LocalSnowCoverUniforms = {
    /** Areas in use, from the start of the two arrays. */
    uGrediceLocalSnowAreaCount: IUniform<number>;
    /** Per area: centre x, centre z, half width, half depth. */
    uGrediceLocalSnowAreas: IUniform<Float32Array>;
    /** Per area: its cover, 0 to 1. */
    uGrediceLocalSnowAmounts: IUniform<Float32Array>;
};

export function createLocalSnowCoverUniforms(): LocalSnowCoverUniforms {
    return {
        uGrediceLocalSnowAreaCount: { value: 0 },
        uGrediceLocalSnowAreas: {
            value: new Float32Array(uniformCapacity * 4),
        },
        uGrediceLocalSnowAmounts: {
            value: new Float32Array(uniformCapacity),
        },
    };
}

/** No local cover: for a material outside a scene (a preview, a test). */
export const inertLocalSnowCoverUniforms = createLocalSnowCoverUniforms();

function glslFloat(value: number) {
    return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/**
 * Shader declarations of the local cover, for a vertex or a fragment
 * shader. `grediceLocalSnowCover(xz)` is the snow amount at a world
 * position, before a surface's own coverage multiplier
 * (`resolveLocalSnowCover`). With no areas the loop does not run.
 */
export const localSnowCoverShaderPars = /* glsl */ `
#define GREDICE_LOCAL_SNOW_AREAS ${uniformCapacity}
uniform int uGrediceLocalSnowAreaCount;
uniform vec4 uGrediceLocalSnowAreas[GREDICE_LOCAL_SNOW_AREAS];
uniform float uGrediceLocalSnowAmounts[GREDICE_LOCAL_SNOW_AREAS];

float grediceLocalSnowCover(vec2 worldXZ) {
    float cover = 0.0;
    for (int i = 0; i < GREDICE_LOCAL_SNOW_AREAS; i++) {
        if (i >= uGrediceLocalSnowAreaCount) break;
        vec4 area = uGrediceLocalSnowAreas[i];
        float outside = length(max(abs(worldXZ - area.xy) - area.zw, 0.0));
        // Thins to a dusting over the first tiles out, then fades away.
        float shape = outside < ${glslFloat(localSnowCoverStyle.thinTiles)}
            ? mix(
                1.0,
                ${glslFloat(localSnowCoverStyle.dustingAmount)},
                outside / ${glslFloat(localSnowCoverStyle.thinTiles)}
            )
            : ${glslFloat(localSnowCoverStyle.dustingAmount)} * clamp(
                1.0 -
                    (outside - ${glslFloat(localSnowCoverStyle.thinTiles)}) /
                    ${glslFloat(localSnowCoverStyle.fadeTiles - localSnowCoverStyle.thinTiles)},
                0.0,
                1.0
            );
        cover = max(cover, uGrediceLocalSnowAmounts[i] * shape);
    }
    return cover;
}
`;

type FieldArea = {
    key: string;
    /** Where the area is now; it glides to `target`. */
    rect: LocalSnowCoverRect;
    /** Where the area should be; null once it is melting away. */
    target: LocalSnowCoverRect | null;
    amount: number;
};

function damp(from: number, to: number, speed: number, delta: number) {
    return from + (to - from) * (1 - Math.exp(-speed * delta));
}

function rectsEqual(a: LocalSnowCoverRect, b: LocalSnowCoverRect) {
    return (
        a.x === b.x &&
        a.z === b.z &&
        a.halfWidth === b.halfWidth &&
        a.halfDepth === b.halfDepth
    );
}

/** Whether the covers of two rectangles, fades included, meet. */
function coversMeet(a: LocalSnowCoverRect, b: LocalSnowCoverRect) {
    const reach = 2 * localSnowCoverStyle.fadeTiles;
    return (
        Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth + reach &&
        Math.abs(a.z - b.z) < a.halfDepth + b.halfDepth + reach
    );
}

function unionRect(
    a: LocalSnowCoverRect,
    b: LocalSnowCoverRect,
): LocalSnowCoverRect {
    const minX = Math.min(a.x - a.halfWidth, b.x - b.halfWidth);
    const maxX = Math.max(a.x + a.halfWidth, b.x + b.halfWidth);
    const minZ = Math.min(a.z - a.halfDepth, b.z - b.halfDepth);
    const maxZ = Math.max(a.z + a.halfDepth, b.z + b.halfDepth);
    return {
        x: (minX + maxX) / 2,
        z: (minZ + maxZ) / 2,
        halfWidth: (maxX - minX) / 2,
        halfDepth: (maxZ - minZ) / 2,
    };
}

function copyRect(rect: LocalSnowCoverRect): LocalSnowCoverRect {
    return {
        x: rect.x,
        z: rect.z,
        halfWidth: rect.halfWidth,
        halfDepth: rect.halfDepth,
    };
}

const noReach: readonly LocalSnowCoverRect[] = [];

/**
 * The local snow cover of one scene: the areas asked for, eased so nothing
 * pops (GAME_ART.md "Weather > Blends"), written to the shared uniforms.
 *
 * A new area's cover grows from nothing and a removed one melts away. An
 * area that changes where its covers still meet (its patch grew, or its
 * block moved a few tiles) glides to its new rectangle; one that moves
 * further melts where it was and grows where it is now. Areas are told
 * apart by `key`; while one melts, another of the same key may grow
 * elsewhere.
 */
export class LocalSnowCoverField {
    readonly uniforms = createLocalSnowCoverUniforms();

    /** Areas asked for beyond `capacity`, which get no cover. */
    droppedAreaCount = 0;

    private readonly owners = new Map<object, readonly LocalSnowCoverArea[]>();
    private areas: FieldArea[] = [];
    private readonly listeners = new Set<() => void>();
    private reach: readonly LocalSnowCoverRect[] = noReach;
    private settling = false;
    private version = 0;

    /**
     * Sets the areas one owner asks for, replacing its earlier ones; an
     * empty list withdraws them. Owners add up. `immediate` skips the easing:
     * the cover is at once what is asked for (another garden is shown, and
     * the last one's snow must not melt on it).
     */
    setAreas(
        owner: object,
        areas: readonly LocalSnowCoverArea[],
        { immediate = false }: { immediate?: boolean } = {},
    ) {
        if (areas.length === 0) {
            this.owners.delete(owner);
        } else {
            this.owners.set(owner, areas);
        }

        const wanted = new Map<string, LocalSnowCoverRect>();
        for (const ownerAreas of this.owners.values()) {
            for (const area of ownerAreas) {
                if (!wanted.has(area.key)) {
                    wanted.set(area.key, copyRect(area));
                }
            }
        }

        const live: FieldArea[] = [];
        const unmatched: FieldArea[] = [];
        for (const area of this.areas) {
            const target = wanted.get(area.key);
            if (target && coversMeet(area.rect, target)) {
                // Still there, or back before it had melted: it glides.
                wanted.delete(area.key);
                live.push({ ...area, target });
            } else {
                unmatched.push(area);
            }
        }
        const melting: FieldArea[] = [];
        for (const area of unmatched) {
            // Its patch is still there under another key (another magic
            // block now names it): the cover stays and takes the new key.
            const heir = [...wanted].find(([, target]) =>
                coversMeet(area.rect, target),
            );
            if (heir) {
                const [key, target] = heir;
                wanted.delete(key);
                live.push({ ...area, key, target });
            } else if (area.amount > 0) {
                // Gone, or too far away to glide there: it melts where it
                // is, and the area starts again at its new place below.
                melting.push({ ...area, target: null });
            }
        }
        for (const [key, target] of wanted) {
            live.push({ key, rect: copyRect(target), target, amount: 0 });
        }

        // Live areas come first, so a full field never drops one in favour
        // of an area on its way out; melting ones take the room that is left.
        const { capacity } = localSnowCoverStyle;
        this.droppedAreaCount = Math.max(0, live.length - capacity);
        const kept = live.slice(0, capacity);
        if (immediate) {
            this.areas = kept.map((area) => ({
                ...area,
                amount: 1,
                rect: area.target ? copyRect(area.target) : area.rect,
            }));
        } else {
            this.areas = [...kept, ...melting].slice(0, uniformCapacity);
        }
        this.refresh();
    }

    /**
     * The snow amount that lies at a point now, before a surface's coverage
     * multiplier: what the shaders work out from the uniforms.
     */
    resolveCover(x: number, z: number) {
        let cover = 0;
        for (const area of this.areas) {
            cover = Math.max(
                cover,
                area.amount * resolveLocalSnowCover(area.rect, x, z),
            );
        }
        return cover;
    }

    /** Counts up whenever the cover changes, anywhere. */
    getVersion() {
        return this.version;
    }

    /**
     * Eases every area toward its target over `delta` seconds and writes
     * the uniforms. Returns whether anything is still moving.
     */
    advance(delta: number) {
        if (!this.settling || !(delta > 0)) {
            return this.settling;
        }

        const { dampingSpeed, settleThreshold } = localSnowCoverStyle;
        const near = (value: number, target: number) =>
            Math.abs(value - target) <= settleThreshold;
        let removed = false;
        let settling = false;
        for (const area of this.areas) {
            const targetAmount = area.target ? 1 : 0;
            area.amount = damp(area.amount, targetAmount, dampingSpeed, delta);
            let settled = near(area.amount, targetAmount);
            if (settled) {
                area.amount = targetAmount;
            }
            if (area.target) {
                const { rect, target } = area;
                rect.x = damp(rect.x, target.x, dampingSpeed, delta);
                rect.z = damp(rect.z, target.z, dampingSpeed, delta);
                rect.halfWidth = damp(
                    rect.halfWidth,
                    target.halfWidth,
                    dampingSpeed,
                    delta,
                );
                rect.halfDepth = damp(
                    rect.halfDepth,
                    target.halfDepth,
                    dampingSpeed,
                    delta,
                );
                if (
                    near(rect.x, target.x) &&
                    near(rect.z, target.z) &&
                    near(rect.halfWidth, target.halfWidth) &&
                    near(rect.halfDepth, target.halfDepth)
                ) {
                    area.rect = copyRect(target);
                } else {
                    settled = false;
                }
            } else if (settled) {
                removed = true;
            }
            settling ||= !settled;
        }

        if (removed) {
            this.areas = this.areas.filter(
                (area) => area.target || area.amount > 0,
            );
        }
        if (removed || !settling) {
            // The reach shrinks only once an area has arrived or melted.
            this.refresh();
        } else {
            this.writeUniforms();
        }
        return this.settling;
    }

    /** Whether any area is still growing, gliding or melting. */
    isSettling() {
        return this.settling;
    }

    /**
     * Everywhere cover shows or is about to: each area where it is and where
     * it is going. A new list whenever it changes, so it can be a snapshot.
     */
    getReach = () => this.reach;

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    private refresh() {
        this.settling = this.areas.some(
            (area) =>
                area.amount !== (area.target ? 1 : 0) ||
                (area.target !== null && !rectsEqual(area.rect, area.target)),
        );
        this.writeUniforms();

        const reach = this.areas.map((area) =>
            area.target ? unionRect(area.rect, area.target) : area.rect,
        );
        const unchanged =
            reach.length === this.reach.length &&
            reach.every((rect, index) => {
                const previous = this.reach[index];
                return previous !== undefined && rectsEqual(rect, previous);
            });
        if (unchanged) {
            return;
        }
        this.reach = reach.length > 0 ? reach.map(copyRect) : noReach;
        for (const listener of this.listeners) {
            listener();
        }
    }

    private writeUniforms() {
        this.version += 1;
        const { uniforms } = this;
        const rects = uniforms.uGrediceLocalSnowAreas.value;
        const amounts = uniforms.uGrediceLocalSnowAmounts.value;
        uniforms.uGrediceLocalSnowAreaCount.value = this.areas.length;
        this.areas.forEach((area, index) => {
            rects.set(
                [
                    area.rect.x,
                    area.rect.z,
                    area.rect.halfWidth,
                    area.rect.halfDepth,
                ],
                index * 4,
            );
            amounts[index] = area.amount;
        });
    }
}
