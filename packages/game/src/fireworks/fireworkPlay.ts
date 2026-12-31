import { MathUtils, Quaternion, Vector3 } from 'three';
import {
    createFireworkField,
    type FireworkField,
    type FireworkQuadTarget,
} from '../newYear/fireworks/fireworkField';
import { getFireworkShape } from '../newYear/fireworks/fireworkShapes';
import {
    type FireworkKind,
    type FireworkShell,
    type FireworkSoundCue,
    getFireworkSoundCues,
} from '../newYear/fireworks/fireworkShow';
import {
    type FireworkCue,
    type FireworkProgramme,
    getFireworkProgrammeSeconds,
    isGroundFirework,
    type ResolvedFireworkCue,
    resolveFireworkCue,
    showTilesPerTile,
} from './fireworkProgramme';
import type { FireworkLook } from './fireworkQuads';
import {
    type FireworkView,
    getFireworkHeading,
    getFireworkSetback,
    getFireworkViewScale,
} from './fireworkView';

export type FireworkPoint = Readonly<{ x: number; y: number; z: number }>;

/** Where a mesh's quads end, for the next firework to go on from. */
export type FireworkPen = { count: number; target: FireworkQuadTarget };

/**
 * The engine starts rockets, comets, mines and fountains this far below its
 * viewer. `fireworkPlay.unit.ts` fails when that changes.
 */
const engineGroundY = -5;
/**
 * Straight ahead of the engine's viewer, where a picture stands upright. The
 * engine shrinks a picture that is too wide for its distance, so it is far.
 */
const engineBurstDistance = 100;

/** Less motion: each firework is one still picture that comes and goes. */
const calmFadeInSeconds = 0.9;
const calmFadeOutSeconds = 1.2;
/** Share of its life at which a firework looks its best. */
const calmMoment = 0.34;

/** The engine's fastest stars fly a little past the nominal radius. */
const widestStar = 1.05;

/** Dimmer than this, a star is not worth a quad. */
const faintest = 0.03;
/** Width beside the show's stars, which are made for a large dark sky. */
const lookWidth: Record<FireworkLook, number> = { glow: 1.75, paint: 0.8 };
/** A picture has few stars, and each has to count. */
const pictureWidth: Record<FireworkLook, number> = { glow: 1.7, paint: 1.4 };
/** Long trails lie side by side, and would close up into a disc. */
const trailWidth: Record<FireworkLook, number> = { glow: 0.85, paint: 0.6 };
/**
 * The show lights up a dark sky. Over a garden the same flash changed more of
 * the screen at once than lightning may, so here it is only a hint (see
 * "Comfort" in `docs/fireworks.md`).
 */
const flashShare = 0.35;
/** Pixels. A thinner quad flickers between two rows of them. */
const thinnestStar = 1.6;
/** Thinner than this many pixels, a piece of a trail is not missed. */
const lostStar = 0.45;
/** Evens out the glitter of long trails, which is quicker than 3 a second. */
const steadyTrail = 1.5;

/** Pulls a colour towards its own hue, and a pale one further. */
const lookDepth: Record<FireworkLook, readonly [all: number, pale: number]> = {
    glow: [0.8, 0.9],
    paint: [1.25, 1.8],
};

/** Green beside the blue of a star that still stands out from a blue sky. */
const skyGreen = 0.25;

const yAxis = new Vector3(0, 1, 0);

/** One engine field with one firework, and how it stands in the scene. */
type Part = {
    field: FireworkField;
    /** The spot in the field that belongs on the anchor in the scene. */
    pivotY: number;
    pivotZ: number;
    /**
     * `camera` faces the viewer fully, `upright` only turns around y and
     * `path` also leans, from the launch point to where the rocket opens.
     */
    turn: 'camera' | 'path' | 'upright';
    /** Lean to the right, in radians. */
    lean: number;
};

/** Which way a firework faces and how far back it opens. */
type Stand = { heading: number; setback: number };

type PreparedCue = {
    burst: Part;
    climb: Part | null;
    cue: ResolvedFireworkCue;
    end: number;
    point: FireworkPoint;
    /**
     * On the ground a firework stays where it opened, or the sky would
     * swing around someone who walks past the box.
     */
    stand: Stand | null;
    start: number;
};

type PlayOptions = {
    calm: boolean;
    density: number;
    /** Launch points by name. A cue without a name takes the first. */
    points: Readonly<Record<string, FireworkPoint>>;
    programme: FireworkProgramme;
    /** Two boxes of one kind get different stars. */
    seed?: number;
};

function createShell(
    cue: ResolvedFireworkCue,
    id: number,
    seed: number,
): FireworkShell {
    return {
        azimuth: 0,
        burstAt: cue.at,
        colors: cue.colors,
        distance: engineBurstDistance,
        elevation: 0,
        id,
        kind: cue.kind,
        launchSeconds: cue.climb,
        lifeSeconds: cue.life,
        power: cue.power,
        seed,
        shape: cue.shape,
        size: cue.size,
    };
}

function prepareCue(
    source: FireworkCue,
    index: number,
    { calm, density, points, seed = 1 }: PlayOptions,
): PreparedCue {
    const cue = resolveFireworkCue(source);
    const point =
        cue.from === undefined ? Object.values(points)[0] : points[cue.from];
    if (!point) throw new Error(`No launch point ${cue.from ?? ''}`);
    const shell = createShell(cue, index, seed * 104_729 + index * 7_919);
    const ground = isGroundFirework(cue.kind);
    // A small firework fills up with fewer stars.
    const options = {
        calm,
        density: density * MathUtils.clamp(0.35 + cue.scale * 0.65, 0.5, 1),
    };
    const lean = MathUtils.degToRad(cue.lean);
    const burst: Part = {
        field: createFireworkField({
            ...options,
            shells: [
                {
                    ...shell,
                    // A comet drifts to the side its azimuth is on.
                    azimuth: ground && lean < 0 ? -1 : 0,
                    distance: ground ? 0 : engineBurstDistance,
                    launchSeconds: 0,
                },
            ],
        }),
        pivotY: ground ? engineGroundY : 0,
        pivotZ: ground ? 0 : -engineBurstDistance,
        lean: ground ? lean : 0,
        turn: cue.kind === 'shape' ? 'camera' : 'upright',
    };
    // A rocket climbs straight up in its own field, and the field leans.
    const climbs = !ground && !calm && cue.climb > 0;
    const climbed = Math.hypot(cue.x, cue.up) * showTilesPerTile;
    const climb: Part | null = climbs
        ? {
              field: createFireworkField({
                  ...options,
                  shells: [
                      {
                          ...shell,
                          distance: Math.max(1, climbed + engineGroundY),
                          elevation: 90,
                          kind: 'peony',
                      },
                  ],
              }),
              pivotY: engineGroundY,
              pivotZ: 0,
              lean: 0,
              turn: 'path',
          }
        : null;
    return {
        burst,
        climb,
        cue,
        end: cue.at + cue.life,
        point,
        stand: null,
        start: climbs ? cue.at - cue.climb : cue.at,
    };
}

const scratchCapacity = 4_096;
const scratch: FireworkQuadTarget = {
    capacity: scratchCapacity,
    colors: new Float32Array(scratchCapacity * 3),
    matrices: new Float32Array(scratchCapacity * 16),
};
const turn = new Quaternion();
const leanTurn = new Quaternion();
const way = new Vector3();
const axisX = new Vector3();
const axisY = new Vector3();
const axisZ = new Vector3();

function getCalmFade(age: number, life: number) {
    return (
        MathUtils.smoothstep(age, 0, calmFadeInSeconds) *
        (1 - MathUtils.smoothstep(age, life - calmFadeOutSeconds, life))
    );
}

/** How far above its middle a burst gets, beside its nominal radius. */
function getBurstReach({ kind, shape }: ResolvedFireworkCue) {
    if (kind !== 'shape') return widestStar;
    return getFireworkShape(shape ?? 'heart').reduce(
        (highest, { y }) => Math.max(highest, y),
        0.1,
    );
}

/** Kinds drawn as lines rather than dots. */
const trailedKinds: ReadonlySet<FireworkKind> = new Set([
    'chrysanthemum',
    'comet',
    'kamuro',
    'mine',
    'palm',
    'willow',
]);

function isLongTrail({ kind }: Pick<ResolvedFireworkCue, 'kind'>) {
    return kind === 'kamuro' || kind === 'willow';
}

/** A smaller firework has finer stars, but never as fine as its size. */
function getStarWidth(cue: ResolvedFireworkCue, look: FireworkLook) {
    const { kind, scale } = cue;
    const width = lookWidth[look] * Math.min(1.1, Math.sqrt(scale));
    if (kind === 'shape') return width * pictureWidth[look];
    return isLongTrail(cue) ? width * trailWidth[look] : width;
}

/**
 * Moves what the engine drew into the scene. The engine dims a star to put
 * it out, but a dark star over a bright garden is soot, so here it keeps
 * its colour and shrinks. A `flash` is only light and stays as it is.
 */
function copyQuads({
    count,
    fade,
    flash = false,
    look,
    offset,
    pen,
    pivotY,
    pivotZ,
    pixel,
    scale,
    steady,
    trailed,
    width,
}: {
    count: number;
    /** Evens out how the engine lets a star flicker. */
    steady: number;
    /** Whether the quads are pieces of long trails. */
    trailed: boolean;
    fade: number;
    flash?: boolean;
    look: FireworkLook;
    offset: Vector3;
    pen: FireworkPen;
    pivotY: number;
    pivotZ: number;
    /** One pixel at this firework, in tiles. */
    pixel: number;
    scale: number;
    width: number;
}) {
    const { colors: fromColors, matrices: from } = scratch;
    const [deepAll, deepPale] = lookDepth[look];
    const { capacity, colors, matrices } = pen.target;
    // The rows of the turn, scaled: its columns are where the axes go.
    const xx = axisX.x * scale;
    const xy = axisY.x * scale;
    const xz = axisZ.x * scale;
    const yx = axisX.y * scale;
    const yy = axisY.y * scale;
    const yz = axisZ.y * scale;
    const zx = axisX.z * scale;
    const zy = axisY.z * scale;
    const zz = axisZ.z * scale;
    for (let index = 0; index < count; index += 1) {
        if (pen.count >= capacity) return;
        let r = fromColors[index * 3] * fade;
        let g = fromColors[index * 3 + 1] * fade;
        let b = fromColors[index * 3 + 2] * fade;
        const brightness = Math.max(r, g, b);
        if (brightness < faintest) continue;
        const source = index * 16;
        let long = 1;
        let wide = 1;
        if (!flash) {
            const pale = Math.min(r, g, b) / brightness;
            const depth = deepAll + pale * deepPale;
            r = (r / brightness) ** depth;
            g = (g / brightness) ** depth;
            b = (b / brightness) ** depth;
            if (look === 'paint' && b > g && g > skyGreen) {
                r *= skyGreen / g;
                g = skyGreen;
            }
            const burning = Math.min(1, brightness * steady) ** 0.6;
            wide = width * burning;
            // Pieces of a trail only get thinner, or gaps would open in it
            // and flicker as it moves.
            if (!trailed) long = 0.45 + 0.55 * burning;
            const drawn =
                (Math.hypot(
                    from[source + 4],
                    from[source + 5],
                    from[source + 6],
                ) *
                    scale *
                    wide) /
                pixel;
            if (drawn < lostStar) continue;
            wide *= Math.max(1, thinnestStar / drawn);
        }
        const slot = pen.count * 16;
        for (let column = 0; column < 3; column += 1) {
            const at = source + column * 4;
            const to = slot + column * 4;
            const stretch = column === 0 ? long : column === 1 ? wide : 1;
            const x = from[at] * stretch;
            const y = from[at + 1] * stretch;
            const z = from[at + 2] * stretch;
            matrices[to] = xx * x + xy * y + xz * z;
            matrices[to + 1] = yx * x + yy * y + yz * z;
            matrices[to + 2] = zx * x + zy * y + zz * z;
            matrices[to + 3] = 0;
        }
        const x = from[source + 12];
        const y = from[source + 13] - pivotY;
        const z = from[source + 14] - pivotZ;
        matrices[slot + 12] = xx * x + xy * y + xz * z + offset.x;
        matrices[slot + 13] = yx * x + yy * y + yz * z + offset.y;
        matrices[slot + 14] = zx * x + zy * y + zz * z + offset.z;
        matrices[slot + 15] = 1;
        colors[pen.count * 3] = r;
        colors[pen.count * 3 + 1] = g;
        colors[pen.count * 3 + 2] = b;
        pen.count += 1;
    }
}

/**
 * Plays one programme from its launch points. Like the show it is made
 * from, a second of it always looks the same: there is nothing to simulate
 * and nothing to catch up on after a pause.
 */
export function createFireworkPlay(options: PlayOptions) {
    const { calm, programme } = options;
    const cues = programme.cues
        .map((cue, index) => prepareCue(cue, index, options))
        .sort((left, right) => left.cue.at - right.cue.at);
    if (calm) {
        // A still burst does not thin out, so it makes way for a picture.
        for (const { cue: picture } of cues) {
            if (picture.kind !== 'shape') continue;
            for (const prepared of cues) {
                if (prepared.cue.at >= picture.at) continue;
                prepared.end = Math.min(
                    prepared.end,
                    picture.at + calmFadeInSeconds,
                );
            }
        }
    }
    const extents = cues.map(({ cue }) => {
        const radius = cue.size / showTilesPerTile;
        return isGroundFirework(cue.kind)
            ? { radius: 0.2, up: radius + 0.5 }
            : { radius: radius * getBurstReach(cue), up: cue.up };
    });
    const soundCues = getFireworkSoundCues(
        cues.map(({ cue }, index) => ({
            ...createShell(cue, index, 0),
            launchSeconds: calm ? 0 : cue.climb,
        })),
    );
    const offset = new Vector3();
    /** The camera's axes, turned to the firework at hand. */
    const sight = {
        back: new Vector3(),
        right: new Vector3(),
        up: new Vector3(),
    };
    const basis = {
        rightX: 0,
        rightY: 0,
        rightZ: 0,
        upX: 0,
        upY: 0,
        upZ: 0,
    };

    /**
     * The overview sees everything from one side. From the ground each
     * firework has its own line of sight, and a streak that is not turned
     * to it falls apart as it flies away.
     */
    function readSight(view: FireworkView, x: number, y: number, z: number) {
        sight.back.copy(view.back);
        sight.right.copy(view.right);
        sight.up.copy(view.up);
        if (view.height > 0) return;
        sight.back
            .copy(view.position)
            .sub(axisX.set(x, y, z))
            .normalize();
        sight.right.crossVectors(view.up, sight.back);
        // Right above the head of the camera there is no side to choose.
        if (sight.right.lengthSq() < 0.001) sight.right.copy(view.right);
        sight.right.normalize();
        sight.up.crossVectors(sight.back, sight.right);
    }

    function getStand(prepared: PreparedCue, view: FireworkView): Stand {
        if (view.height > 0) prepared.stand = null;
        else if (prepared.stand) return prepared.stand;
        const stand = {
            heading: getFireworkHeading(view, prepared.point),
            setback: getFireworkSetback(view, prepared.point, extents),
        };
        if (view.height <= 0) prepared.stand = stand;
        return stand;
    }

    /** Stands a part in the scene and returns its scale. */
    function placePart(
        part: Part,
        prepared: PreparedCue,
        view: FireworkView,
        time: number,
    ) {
        const { cue, point } = prepared;
        const { heading, setback } = getStand(prepared, view);
        const size = getFireworkViewScale(view, point, extents);
        const fromGround = isGroundFirework(cue.kind);
        // From the launch point to where it opens, seen from the front.
        way.set(cue.x * size, cue.up * size, -setback);
        const straight = Math.hypot(way.x, way.y);
        const stretch = part.turn === 'path' ? way.length() / straight : 1;
        turn.setFromAxisAngle(yAxis, heading);
        offset.set(point.x, point.y, point.z);
        if (part.turn !== 'path' && !fromGround) {
            offset.add(axisX.copy(way).applyQuaternion(turn));
        }
        axisY.copy(offset);
        if (part.turn === 'path') {
            // Where the engine has the rocket by now.
            const left = MathUtils.clamp((cue.at - time) / cue.climb, 0, 1);
            axisX.copy(way).applyQuaternion(turn);
            axisY.addScaledVector(axisX, 1 - left ** 2);
        }
        readSight(view, axisY.x, axisY.y, axisY.z);
        if (part.turn === 'camera') {
            axisX.copy(sight.right);
            axisY.copy(sight.up);
            axisZ.copy(sight.back);
        } else {
            if (part.turn === 'upright') {
                way.set(Math.sin(part.lean), Math.cos(part.lean), 0);
            }
            turn.multiply(leanTurn.setFromUnitVectors(yAxis, way.normalize()));
            axisX.set(1, 0, 0).applyQuaternion(turn);
            axisY.set(0, 1, 0).applyQuaternion(turn);
            axisZ.set(0, 0, 1).applyQuaternion(turn);
        }
        // The camera's axes as the field sees them.
        basis.rightX = sight.right.dot(axisX);
        basis.rightY = sight.right.dot(axisY);
        basis.rightZ = sight.right.dot(axisZ);
        basis.upX = sight.up.dot(axisX);
        basis.upY = sight.up.dot(axisY);
        basis.upZ = sight.up.dot(axisZ);
        return {
            pixel:
                view.height > 0
                    ? view.pixel
                    : view.pixel * view.position.distanceTo(offset),
            scale: (size / showTilesPerTile) * stretch,
            stretch,
        };
    }

    return {
        seconds: getFireworkProgrammeSeconds(programme),
        /** What to play and when, thinned like the show's. */
        soundCues: soundCues as readonly FireworkSoundCue[],
        /** Adds this second of the programme to the scene's quads. */
        draw({
            glows,
            look,
            stars,
            time,
            view,
        }: {
            glows: FireworkPen;
            look: FireworkLook;
            stars: FireworkPen;
            time: number;
            view: FireworkView;
        }) {
            for (const prepared of cues) {
                const { burst, climb, cue, end, start } = prepared;
                if (time < start || time >= end) continue;
                const rising = time < cue.at;
                const part = rising ? climb : burst;
                if (!part) continue;
                const life = end - cue.at;
                const fade = calm ? getCalmFade(time - cue.at, life) : 1;
                const moment = calm ? cue.at + cue.life * calmMoment : time;
                const { field, pivotY, pivotZ } = part;
                const { pixel, scale, stretch } = placePart(
                    part,
                    prepared,
                    view,
                    time,
                );
                const place = {
                    fade,
                    look,
                    offset,
                    pivotY,
                    pivotZ,
                    pixel,
                    scale,
                    steady: isLongTrail(cue) ? steadyTrail : 1,
                    trailed: rising || trailedKinds.has(cue.kind),
                    // A longer way makes a longer trail, not a thicker one.
                    width: rising
                        ? lookWidth[look] / stretch
                        : getStarWidth(cue, look),
                };
                copyQuads({
                    ...place,
                    count: field.writeStars(moment, basis, scratch),
                    pen: stars,
                });
                // By day a flash would only be fog.
                if (rising || look === 'paint') continue;
                copyQuads({
                    ...place,
                    count: field.writeGlows(moment, basis, scratch),
                    fade: fade * flashShare,
                    flash: true,
                    pen: glows,
                });
            }
        },
    };
}

export type FireworkPlay = ReturnType<typeof createFireworkPlay>;
