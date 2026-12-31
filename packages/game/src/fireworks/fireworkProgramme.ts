import {
    type FireworkShapeName,
    fireworkShapeNames,
} from '../newYear/fireworks/fireworkShapes';
import {
    createFireworkShow,
    type FireworkKind,
    type FireworkShell,
    fireworkLifeSeconds,
} from '../newYear/fireworks/fireworkShow';

/** One effect of the New Year show. A picture names what it draws. */
export type FireworkEffect =
    | Exclude<FireworkKind, 'shape'>
    | `shape:${FireworkShapeName}`;

/**
 * One firework of a programme. Lengths are in tiles at the programme's own
 * scale, seen from the front: the scene turns every programme to its viewer.
 */
export type FireworkCue = {
    /** The second it opens. A comet, mine or fountain leaves the ground. */
    at: number;
    effect: FireworkEffect;
    /** Launch point it comes from. Without a name, the first one. */
    from?: string;
    /** How far to the right of its launch point it opens. */
    x?: number;
    /** How high above its launch point it opens. */
    up?: number;
    /** Degrees a comet, mine or fountain leans to the right. */
    lean?: number;
    /** Size beside the same effect in the New Year show. */
    scale?: number;
    /** Without colours it takes those of the New Year show. */
    colors?: readonly [string, string];
    /** Seconds the rocket climbs before it opens. 0 shows no rocket. */
    climb?: number;
    /** 0 to 1: how loud it is and how bright its flash. */
    power?: number;
};

/** A box, a birthday or a two-minute show: a list of fireworks in time. */
export type FireworkProgramme = { cues: readonly FireworkCue[] };

/** A cue with every choice made. */
export type ResolvedFireworkCue = Required<Omit<FireworkCue, 'from'>> &
    Pick<FireworkCue, 'from'> & {
        kind: FireworkKind;
        /** Radius of the full burst in the engine's units. */
        size: number;
        shape: FireworkShapeName | undefined;
    };

/** One tile here is ten in the show, which is seen from far away. */
export const showTilesPerTile = 10;

export function isGroundFirework(kind: FireworkKind) {
    return kind === 'comet' || kind === 'mine' || kind === 'fountain';
}

function isFireworkKind(value: string): value is FireworkKind {
    return Object.hasOwn(fireworkLifeSeconds, value);
}

/** Every effect a programme can use, read from the show's own engine. */
export const fireworkEffects: readonly FireworkEffect[] = [
    ...Object.keys(fireworkLifeSeconds)
        .filter(isFireworkKind)
        .filter((kind) => kind !== 'shape'),
    ...fireworkShapeNames.map((shape) => `shape:${shape}` as const),
];

function getShellEffect({ kind, shape }: FireworkShell): FireworkEffect {
    return kind === 'shape' ? `shape:${shape ?? 'heart'}` : kind;
}

let showShells: Map<FireworkEffect, FireworkShell> | null = null;

/** How the New Year show first fires an effect, so its tuning is shared. */
function getShowShell(effect: FireworkEffect) {
    if (!showShells) {
        showShells = new Map();
        for (const shell of createFireworkShow()) {
            const name = getShellEffect(shell);
            if (!showShells.has(name)) showShells.set(name, shell);
        }
    }
    const shell = showShells.get(effect);
    if (!shell) throw new Error(`The New Year show has no ${effect}`);
    return shell;
}

export function resolveFireworkCue(cue: FireworkCue): ResolvedFireworkCue {
    const shell = getShowShell(cue.effect);
    const scale = cue.scale ?? 1;
    const size = shell.size * scale;
    return {
        at: cue.at,
        climb: cue.climb ?? shell.launchSeconds,
        colors: cue.colors ?? shell.colors,
        effect: cue.effect,
        from: cue.from,
        kind: shell.kind,
        lean: cue.lean ?? 0,
        power: cue.power ?? shell.power,
        scale,
        shape: shell.shape,
        size,
        up: cue.up ?? 1 + (size / showTilesPerTile) * 1.1,
        x: cue.x ?? 0,
    };
}

/** When the last ember of the programme is out. */
export function getFireworkProgrammeSeconds({ cues }: FireworkProgramme) {
    return cues.reduce(
        (end, cue) =>
            Math.max(
                end,
                cue.at + fireworkLifeSeconds[getShowShell(cue.effect).kind],
            ),
        0,
    );
}
