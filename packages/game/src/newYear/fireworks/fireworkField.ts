import { Color, MathUtils } from 'three';
import { mulberry32 } from '../../scene/weather/sky/cloudBand';
import { getFireworkShape } from './fireworkShapes';
import {
    type FireworkKind,
    type FireworkShell,
    getFireworkEnd,
    getFireworkLife,
} from './fireworkShow';

/** Buffers of one instanced quad mesh: a matrix and a colour per quad. */
export type FireworkQuadTarget = {
    capacity: number;
    colors: Float32Array;
    matrices: Float32Array;
};

/** The camera's right and up, in the field's own space. */
export type FireworkViewBasis = Readonly<{
    rightX: number;
    rightY: number;
    rightZ: number;
    upX: number;
    upY: number;
    upZ: number;
}>;

export type FireworkLight = {
    b: number;
    g: number;
    r: number;
    /** 0 dark to about 1 at the big shell. */
    strength: number;
};

type Motion = {
    /** Air drag: how fast a star slows down. */
    drag: number;
    gravity: number;
    stars: number;
    trail: number;
    trailSeconds: number;
    width: number;
};

const motions: Record<FireworkKind, Motion> = {
    peony: motion(190, 2.2, 3.4, 2, 0.05, 1.9),
    chrysanthemum: motion(130, 1.9, 3.2, 6, 0.07, 1.5),
    willow: motion(92, 1.3, 4.3, 11, 0.1, 1.35),
    palm: motion(16, 1.55, 5, 10, 0.075, 3),
    ring: motion(64, 2, 2.4, 3, 0.05, 1.9),
    saturn: motion(170, 2.1, 2.8, 2, 0.05, 1.8),
    crossette: motion(18, 1.7, 3, 4, 0.06, 2.1),
    crackle: motion(110, 1.9, 3.6, 3, 0.06, 1.4),
    strobe: motion(130, 1.6, 2.1, 0, 0, 2.2),
    shape: motion(0, 2.5, 0.75, 1, 0.045, 2.4),
    kamuro: motion(250, 1.02, 3.1, 11, 0.13, 2),
    comet: motion(1, 1, 0, 12, 0.055, 3.2),
    mine: motion(80, 1.35, 11, 8, 0.065, 1.5),
    fountain: motion(140, 1.2, 9, 2, 0.045, 1),
};

function motion(
    stars: number,
    drag: number,
    gravity: number,
    trail: number,
    trailSeconds: number,
    width: number,
): Motion {
    return { drag, gravity, stars, trail, trailSeconds, width };
}

/** Where ground effects start: under the rim of the garden. */
const groundY = -5;
const crossetteSplitSeconds = 0.72;
const cometClimbSeconds = 1.55;
const fountainStarSeconds = 1.35;
const maximumTrail = 12;
/**
 * Widest half of a picture, in degrees, where the show has its full width.
 * One beside the middle shares the sky with another.
 */
const pictureHalfAngle = { beside: 18, middle: 36 };
const trailOverlap = 1.7;

type StarField = {
    count: number;
    /** Stars before this one take the first colour, the rest the second. */
    coreFrom: number;
    /** Own colour per star, for picture shells. */
    colors: Float32Array | null;
    /** Direction times the star's share of the full radius. */
    offsets: Float32Array;
    phases: Float32Array;
};

type PreparedShell = {
    center: readonly [number, number, number];
    end: number;
    launch: readonly [number, number, number];
    primary: Color;
    secondary: Color;
    shell: FireworkShell;
    start: number;
    stars: StarField | null;
};

/** A picture has to fit whole; other bursts may well leave the screen. */
function fitPicture(shell: FireworkShell, spread: number) {
    if (shell.kind !== 'shape') return shell;
    const halfAngle =
        shell.azimuth === 0 ? pictureHalfAngle.middle : pictureHalfAngle.beside;
    const widest =
        Math.tan(MathUtils.degToRad(halfAngle * spread)) * shell.distance;
    return shell.size > widest ? { ...shell, size: widest } : shell;
}

function direction(azimuth: number, elevation: number, distance: number) {
    const yaw = MathUtils.degToRad(azimuth);
    const pitch = MathUtils.degToRad(elevation);
    const flat = Math.cos(pitch) * distance;
    return [
        Math.sin(yaw) * flat,
        Math.sin(pitch) * distance,
        -Math.cos(yaw) * flat,
    ] as const;
}

/** Share of the way a star has flown, slowed by drag. */
function reachAt(age: number, drag: number) {
    return 1 - Math.exp(-drag * age);
}

/** How far gravity has pulled it down by then. */
function fallAt(age: number, drag: number, gravity: number) {
    return (gravity / drag) * (age - reachAt(age, drag) / drag);
}

function createStars(
    shell: FireworkShell,
    center: readonly [number, number, number],
    density: number,
): StarField {
    const random = mulberry32(shell.seed);
    const { kind } = shell;
    if (kind === 'shape') return createShapeStars(shell, center, random);

    const count = Math.max(
        kind === 'comet' ? 1 : 8,
        Math.round(motions[kind].stars * density),
    );
    const offsets = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    // A ring around a ball, or a small second ball inside the first.
    const coreFrom =
        kind === 'saturn'
            ? Math.ceil(count * 0.45)
            : kind === 'peony'
              ? Math.ceil(count * 0.76)
              : count;
    const centerLength = Math.hypot(...center);
    const turn = random() * Math.PI * 2;
    const tilt = (random() - 0.5) * 1.5;
    for (let index = 0; index < count; index += 1) {
        phases[index] = random();
        let x = 0;
        let y = 0;
        let z = 0;
        let scale = 1;
        const inCore = index >= coreFrom;
        const at = inCore ? index - coreFrom : index;
        const of = inCore ? count - coreFrom : coreFrom;
        if (kind === 'ring' || (kind === 'saturn' && !inCore)) {
            const angle = (at / of) * Math.PI * 2;
            // A tilted circle, turned toward the viewer enough to read.
            x = Math.cos(angle);
            y = Math.sin(angle) * Math.cos(tilt + 0.95);
            z = Math.sin(angle) * Math.sin(tilt + 0.95);
            scale = kind === 'saturn' ? 1.12 : 1;
        } else if (kind === 'mine' || kind === 'fountain') {
            const angle = random() * Math.PI * 2;
            const lean = random() ** 0.7 * (kind === 'mine' ? 0.34 : 0.2);
            x = Math.cos(angle) * lean;
            z = Math.sin(angle) * lean;
            y = 1;
            scale = 0.62 + random() * 0.38;
        } else {
            // Even spread over a ball, with a little jitter.
            y = 1 - ((at + 0.5) / of) * 2;
            const flat = Math.sqrt(Math.max(0, 1 - y * y));
            const angle = turn + at * 2.399_963 + (random() - 0.5) * 0.35;
            x = Math.cos(angle) * flat;
            z = Math.sin(angle) * flat;
            if (kind === 'palm') y = y * 0.55 + 0.35;
            scale = 0.9 + random() * 0.14;
            if (kind === 'saturn') scale *= 0.6;
            else if (inCore) scale *= 0.42;
            else if (kind === 'strobe') scale = 0.45 + random() * 0.55;
            if (kind === 'kamuro') {
                // Fewer stars fly at the viewer, which leaves the middle of
                // the big shell free for the year.
                const toward =
                    (x * center[0] + y * center[1] + z * center[2]) /
                    centerLength;
                const pull = (toward * 0.6) / centerLength;
                x -= center[0] * pull;
                y -= center[1] * pull;
                z -= center[2] * pull;
                scale /= Math.hypot(x, y, z);
            }
        }
        offsets[index * 3] = x * scale;
        offsets[index * 3 + 1] = y * scale;
        offsets[index * 3 + 2] = z * scale;
    }
    return { colors: null, coreFrom, count, offsets, phases };
}

/** A picture stands upright and faces the viewer. */
function createShapeStars(
    shell: FireworkShell,
    center: readonly [number, number, number],
    random: () => number,
): StarField {
    const points = getFireworkShape(shell.shape ?? 'heart');
    const count = points.length;
    const offsets = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const length = Math.hypot(...center);
    const forwardX = center[0] / length;
    const forwardY = center[1] / length;
    const forwardZ = center[2] / length;
    const flat = Math.hypot(forwardX, forwardZ);
    const rightX = -forwardZ / flat;
    const rightZ = forwardX / flat;
    const upX = -rightZ * forwardY;
    const upY = rightZ * forwardX - rightX * forwardZ;
    const upZ = rightX * forwardY;
    const color = new Color();
    for (const [index, point] of points.entries()) {
        const jitter = (random() - 0.5) * 0.025;
        const x = point.x + jitter;
        const y = point.y + (random() - 0.5) * 0.025;
        offsets[index * 3] = rightX * x + upX * y;
        offsets[index * 3 + 1] = upY * y;
        offsets[index * 3 + 2] = rightZ * x + upZ * y;
        phases[index] = random();
        color.set(point.color).toArray(colors, index * 3);
    }
    return { colors, coreFrom: count, count, offsets, phases };
}

/**
 * Draws the show from its clock alone: the same second always gives the
 * same sky, so a pause, a slow phone or a test needs no simulation state.
 * The viewer stands at the origin and looks along -z.
 */
export function createFireworkField({
    calm = false,
    density = 1,
    shells,
    spread = 1,
}: {
    /** Steady stars and no flashes, for people who ask for less motion. */
    calm?: boolean;
    /** Share of the stars and trails to draw. */
    density?: number;
    shells: readonly FireworkShell[];
    /** Pulls the shells ahead closer together for a narrow screen. */
    spread?: number;
}) {
    const prepared = shells.map((planned): PreparedShell => {
        const shell = fitPicture(planned, spread);
        const azimuth =
            Math.abs(shell.azimuth) <= 60
                ? shell.azimuth * spread
                : shell.azimuth;
        const onGround =
            shell.kind === 'comet' ||
            shell.kind === 'mine' ||
            shell.kind === 'fountain';
        const [x, y, z] = direction(azimuth, shell.elevation, shell.distance);
        const lean = mulberry32(shell.seed + 1)() - 0.5;
        const [launchX, , launchZ] = direction(
            azimuth + lean * 9,
            0,
            Math.hypot(x, z),
        );
        return {
            center: [x, onGround ? groundY : y, z],
            end: getFireworkEnd(shell),
            launch: [launchX, groundY, launchZ],
            primary: new Color(shell.colors[0]),
            secondary: new Color(shell.colors[1]),
            shell,
            start: shell.burstAt - shell.launchSeconds,
            stars: null,
        };
    });

    let basis: FireworkViewBasis;
    let target: FireworkQuadTarget;
    let written = 0;
    const reaches = new Float32Array(maximumTrail + 3);
    const falls = new Float32Array(maximumTrail + 3);

    /** A soft quad from one point to another, turned to the camera. */
    function streak(
        x: number,
        y: number,
        z: number,
        fromX: number,
        fromY: number,
        fromZ: number,
        width: number,
        r: number,
        g: number,
        b: number,
    ) {
        if (written >= target.capacity || r + g + b < 0.012) return;
        const { rightX, rightY, rightZ, upX, upY, upZ } = basis;
        const deltaX = x - fromX;
        const deltaY = y - fromY;
        const deltaZ = z - fromZ;
        let alongX = deltaX * rightX + deltaY * rightY + deltaZ * rightZ;
        let alongY = deltaX * upX + deltaY * upY + deltaZ * upZ;
        const length = Math.hypot(alongX, alongY);
        if (length > 0.0001) {
            alongX /= length;
            alongY /= length;
        } else {
            alongX = 1;
            alongY = 0;
        }
        // The quad fades towards both ends, so pieces of a trail overlap.
        const reach = length * trailOverlap + width;
        const { colors, matrices } = target;
        let offset = written * 16;
        matrices[offset] = (rightX * alongX + upX * alongY) * reach;
        matrices[offset + 1] = (rightY * alongX + upY * alongY) * reach;
        matrices[offset + 2] = (rightZ * alongX + upZ * alongY) * reach;
        matrices[offset + 3] = 0;
        matrices[offset + 4] = (upX * alongX - rightX * alongY) * width;
        matrices[offset + 5] = (upY * alongX - rightY * alongY) * width;
        matrices[offset + 6] = (upZ * alongX - rightZ * alongY) * width;
        matrices[offset + 7] = 0;
        matrices[offset + 8] = rightY * upZ - rightZ * upY;
        matrices[offset + 9] = rightZ * upX - rightX * upZ;
        matrices[offset + 10] = rightX * upY - rightY * upX;
        matrices[offset + 11] = 0;
        matrices[offset + 12] = (x + fromX) / 2;
        matrices[offset + 13] = (y + fromY) / 2;
        matrices[offset + 14] = (z + fromZ) / 2;
        matrices[offset + 15] = 1;
        offset = written * 3;
        colors[offset] = r;
        colors[offset + 1] = g;
        colors[offset + 2] = b;
        written += 1;
    }

    function drawClimb(item: PreparedShell, time: number) {
        const { center, launch, shell } = item;
        const steps = density < 0.6 ? 5 : 8;
        let previousX = 0;
        let previousY = 0;
        let previousZ = 0;
        for (let step = 0; step <= steps; step += 1) {
            const progress =
                (time - step * 0.055 - item.start) / shell.launchSeconds;
            if (progress < 0) return;
            const climbed = 1 - (1 - Math.min(1, progress)) ** 2;
            const sway = Math.sin(progress * 9 + shell.id) * 0.16;
            const x = launch[0] + (center[0] - launch[0]) * climbed + sway;
            const y = launch[1] + (center[1] - launch[1]) * climbed;
            const z = launch[2] + (center[2] - launch[2]) * climbed;
            if (step > 0) {
                const fade = (1 - (step - 1) / steps) ** 1.6;
                streak(
                    previousX,
                    previousY,
                    previousZ,
                    x,
                    y,
                    z,
                    0.28 + 0.42 * fade,
                    1.1 * fade,
                    0.62 * fade,
                    0.24 * fade,
                );
            }
            previousX = x;
            previousY = y;
            previousZ = z;
        }
    }

    function drawComet(item: PreparedShell, age: number) {
        const { center, primary, shell } = item;
        const outward = Math.sign(shell.azimuth) || 1;
        const steps = Math.max(4, Math.round(motions.comet.trail * density));
        const spacing =
            (motions.comet.trail * motions.comet.trailSeconds) / steps;
        const fade = 1 - MathUtils.smoothstep(age, 1.2, 2.2);
        let previousX = 0;
        let previousY = 0;
        let previousZ = 0;
        for (let step = 0; step <= steps; step += 1) {
            const at = age - step * spacing;
            if (at < 0) return;
            const climb = Math.min(1.45, at / cometClimbSeconds);
            const height = 1 - (1 - climb) ** 2;
            const x = center[0] + outward * climb * shell.size * 0.13;
            const y = center[1] + height * (shell.size + 5);
            const z = center[2];
            if (step > 0) {
                const glow = fade * (1 - (step - 1) / steps) ** 1.5;
                const heat = step === 1 ? 0.6 : 0;
                streak(
                    previousX,
                    previousY,
                    previousZ,
                    x,
                    y,
                    z,
                    0.3 + motions.comet.width * (1 - step / (steps + 1)) * 0.7,
                    (primary.r + heat) * glow,
                    (primary.g + heat) * glow,
                    (primary.b + heat) * glow,
                );
            }
            previousX = x;
            previousY = y;
            previousZ = z;
        }
    }

    function drawFountain(item: PreparedShell, stars: StarField, time: number) {
        const { center, primary, secondary, shell } = item;
        const { drag, gravity, width } = motions.fountain;
        const age = time - shell.burstAt;
        const burning = getFireworkLife(shell) - fountainStarSeconds;
        const rise = shell.size * 2.4;
        for (let index = 0; index < stars.count; index += 1) {
            const cycle = age / fountainStarSeconds + index / stars.count;
            const own = (cycle % 1) * fountainStarSeconds;
            const born = age - own;
            if (born < 0 || born > burning) continue;
            const pick =
                ((index * 7 + Math.floor(cycle) * 13) % stars.count) * 3;
            const before = Math.max(0, own - 0.06);
            const reach = reachAt(own, drag) * rise;
            const reachBefore = reachAt(before, drag) * rise;
            const fall = fallAt(own, drag, gravity);
            const fallBefore = fallAt(before, drag, gravity);
            const fade = 1 - own / fountainStarSeconds;
            const mix = own / fountainStarSeconds;
            const glow = (0.14 + fade * 0.16) * (calm ? 0.55 : 1);
            const offsetX = stars.offsets[pick];
            const offsetY = stars.offsets[pick + 1];
            const offsetZ = stars.offsets[pick + 2];
            streak(
                center[0] + offsetX * reach,
                center[1] + offsetY * reach - fall,
                center[2] + offsetZ * reach,
                center[0] + offsetX * reachBefore,
                center[1] + offsetY * reachBefore - fallBefore,
                center[2] + offsetZ * reachBefore,
                width * (0.5 + fade * 0.6),
                MathUtils.lerp(secondary.r, primary.r, mix) * glow,
                MathUtils.lerp(secondary.g, primary.g, mix) * glow,
                MathUtils.lerp(secondary.b, primary.b, mix) * glow,
            );
        }
    }

    function drawCrossette(item: PreparedShell, stars: StarField, age: number) {
        const { center, primary, secondary, shell } = item;
        const { drag, gravity, width } = motions.crossette;
        const life = getFireworkLife(shell);
        const split = Math.min(age, crossetteSplitSeconds);
        const reach = reachAt(split, drag) * shell.size;
        const fall = fallAt(age, drag, gravity);
        const own = age - crossetteSplitSeconds;
        const fade = 1 - MathUtils.smoothstep(age, life * 0.62, life);
        const heat = calm ? 0 : Math.exp(-age * 6) * 1.3;
        for (let index = 0; index < stars.count; index += 1) {
            const offsetX = stars.offsets[index * 3];
            const offsetY = stars.offsets[index * 3 + 1];
            const offsetZ = stars.offsets[index * 3 + 2];
            const x = center[0] + offsetX * reach;
            const y = center[1] + offsetY * reach - fall;
            const z = center[2] + offsetZ * reach;
            if (own <= 0) {
                const before = Math.max(0, age - 0.2);
                const reachBefore = reachAt(before, drag) * shell.size;
                streak(
                    x,
                    y,
                    z,
                    center[0] + offsetX * reachBefore,
                    center[1] +
                        offsetY * reachBefore -
                        fallAt(before, drag, gravity),
                    center[2] + offsetZ * reachBefore,
                    width,
                    primary.r + heat,
                    primary.g + heat,
                    primary.b + heat,
                );
                continue;
            }
            // Each star breaks into four that fly apart in a cross.
            const flown = reachAt(own, 2.6) * shell.size * 0.46;
            const flownBefore =
                reachAt(Math.max(0, own - 0.16), 2.6) * shell.size * 0.46;
            const spin = stars.phases[index] * Math.PI;
            const flash = calm ? 0 : Math.exp(-own * 7);
            for (let arm = 0; arm < 4; arm += 1) {
                const angle = spin + (arm * Math.PI) / 2;
                const alongRight = Math.cos(angle);
                const alongUp = Math.sin(angle);
                const armX = basis.rightX * alongRight + basis.upX * alongUp;
                const armY = basis.rightY * alongRight + basis.upY * alongUp;
                const armZ = basis.rightZ * alongRight + basis.upZ * alongUp;
                streak(
                    x + armX * flown,
                    y + armY * flown,
                    z + armZ * flown,
                    x + armX * flownBefore,
                    y + armY * flownBefore,
                    z + armZ * flownBefore,
                    width * 0.82,
                    (secondary.r + flash) * fade,
                    (secondary.g + flash) * fade,
                    (secondary.b + flash) * fade,
                );
            }
        }
    }

    function drawBurst(
        item: PreparedShell,
        stars: StarField,
        time: number,
        age: number,
    ) {
        const { center, primary, secondary, shell } = item;
        const { kind } = shell;
        const settings = motions[kind];
        const { drag, gravity } = settings;
        const life = getFireworkLife(shell);
        const trail = Math.min(
            maximumTrail,
            settings.trail > 1
                ? Math.max(2, Math.round(settings.trail * density))
                : settings.trail,
        );
        const spacing =
            trail > 0 ? (settings.trail * settings.trailSeconds) / trail : 0;
        // The pieces of a long trail stay where the star drew them and fade
        // there. Pieces that fly along behind it would light every spot they
        // pass again and again, about eight times a second.
        const drawn = trail > 3;
        // Calm stars are almost where they fly to when they light up.
        const flown = calm ? 0.8 + age * 0.3 : age;
        const passed = drawn ? Math.floor(flown / spacing) : 0;
        const since = drawn ? flown / spacing - passed : 0;
        const points = drawn ? trail + 2 : trail;
        for (let step = 0; step <= points; step += 1) {
            const at = Math.max(
                0,
                drawn && step > 1
                    ? (passed - step + 2) * spacing
                    : flown - step * spacing,
            );
            reaches[step] =
                reachAt(at, drag) * shell.size * (kind === 'mine' ? 1.75 : 1);
            falls[step] = fallAt(at, drag, gravity);
        }
        const progress = age / life;
        const long = kind === 'willow' || kind === 'kamuro';
        // All stars start in one point, where their light would add up to a
        // hard white disc. The glow is the flash; the stars open out of it.
        const opening = MathUtils.smoothstep(age, 0, calm ? 0.6 : 0.24) ** 2;
        const fade =
            opening *
            (1 - MathUtils.smoothstep(progress, long ? 0.5 : 0.58, 1));
        const heat = Math.exp(-age * 6.5) * (calm ? 0.5 : 1.5);
        const mix = MathUtils.smoothstep(progress, 0.28, 0.62);
        const width =
            settings.width * (0.72 + 0.28 * (1 - progress)) +
            (kind === 'kamuro' ? 0.25 : 0);

        for (let index = 0; index < stars.count; index += 1) {
            const star = index * 3;
            const phase = stars.phases[index];
            const offsetX = stars.offsets[star];
            const offsetY = stars.offsets[star + 1];
            const offsetZ = stars.offsets[star + 2];
            let r = MathUtils.lerp(primary.r, secondary.r, mix);
            let g = MathUtils.lerp(primary.g, secondary.g, mix);
            let b = MathUtils.lerp(primary.b, secondary.b, mix);
            if (stars.colors) {
                r = stars.colors[star];
                g = stars.colors[star + 1];
                b = stars.colors[star + 2];
            } else if (index >= stars.coreFrom) {
                r = secondary.r;
                g = secondary.g;
                b = secondary.b;
            }

            // Stars burn out one by one, not all in the same frame.
            let glow =
                fade *
                (1 -
                    MathUtils.smoothstep(
                        progress,
                        0.66 + phase * 0.3,
                        0.78 + phase * 0.3,
                    ));
            if (kind === 'strobe') {
                const blink = (phase * 7 + time * (1.1 + phase * 0.9)) % 1;
                glow *= calm ? 0.55 : blink < 0.32 ? 1.5 : 0.14;
            } else if (kind === 'shape') {
                glow *= 1.12;
            } else if (long && progress > 0.42 && !calm) {
                // The tips of a willow glitter as it comes down.
                glow *= 0.62 + 0.6 * ((phase * 13 + time * 3.1) % 1);
            }

            let previousX = center[0] + offsetX * reaches[0];
            let previousY = center[1] + offsetY * reaches[0] - falls[0];
            let previousZ = center[2] + offsetZ * reaches[0];
            if (trail === 0) {
                streak(
                    previousX,
                    previousY,
                    previousZ,
                    previousX,
                    previousY,
                    previousZ,
                    width,
                    (r + heat) * glow,
                    (g + heat) * glow,
                    (b + heat) * glow,
                );
            }
            for (let step = 1; step <= points; step += 1) {
                const x = center[0] + offsetX * reaches[step];
                const y = center[1] + offsetY * reaches[step] - falls[step];
                const z = center[2] + offsetZ * reaches[step];
                const behind = drawn ? step - 3 + since : step - 1;
                const along = Math.max(0, behind) / trail;
                const dim =
                    trail === 1
                        ? glow
                        : glow *
                          (1 - along) ** 1.45 *
                          (drawn && step === 3 ? since : 1);
                if (drawn && step === 2) {
                    previousX = x;
                    previousY = y;
                    previousZ = z;
                    continue;
                }
                const spark =
                    step === 1 ? heat + (long ? 0.35 : 0) : heat * 0.3;
                streak(
                    previousX,
                    previousY,
                    previousZ,
                    x,
                    y,
                    z,
                    width * (1 - along * 0.72),
                    (r + spark) * dim,
                    (g + spark) * dim,
                    (b + spark) * dim,
                );
                previousX = x;
                previousY = y;
                previousZ = z;
            }

            if (kind === 'crackle' && age > 1.05) {
                for (let pop = 0; pop < 4; pop += 1) {
                    const popAt = 1.1 + ((phase * 17 + pop * 0.271) % 1) * 1.75;
                    const own = age - popAt;
                    if (own < 0 || own > 0.13) continue;
                    const angle = phase * 40 + pop * 2.1;
                    const popX =
                        center[0] +
                        offsetX * reaches[0] +
                        Math.cos(angle) * 0.9;
                    const popY =
                        center[1] +
                        offsetY * reaches[0] -
                        falls[0] +
                        Math.sin(angle) * 0.9;
                    const popZ = center[2] + offsetZ * reaches[0];
                    const pulse = (1 - own / 0.13) * (calm ? 0.6 : 1.7);
                    streak(
                        popX,
                        popY,
                        popZ,
                        popX,
                        popY,
                        popZ,
                        1.15,
                        pulse,
                        pulse * 0.9,
                        pulse * 0.68,
                    );
                }
            }
        }
    }

    return {
        /** Fills the quads for this second and returns how many it used. */
        writeStars(
            time: number,
            view: FireworkViewBasis,
            quads: FireworkQuadTarget,
        ) {
            basis = view;
            target = quads;
            written = 0;
            for (const item of prepared) {
                if (time < item.start) continue;
                const { shell } = item;
                if (time >= item.end) {
                    // Its stars are not needed again.
                    item.stars = null;
                    continue;
                }
                if (time < shell.burstAt) {
                    drawClimb(item, time);
                    continue;
                }
                const age = time - shell.burstAt;
                if (shell.kind === 'comet') {
                    drawComet(item, age);
                    continue;
                }
                item.stars ??= createStars(shell, item.center, density);
                if (shell.kind === 'fountain') {
                    drawFountain(item, item.stars, time);
                } else if (shell.kind === 'crossette') {
                    drawCrossette(item, item.stars, age);
                } else {
                    drawBurst(item, item.stars, time, age);
                }
            }
            return written;
        },
        /** The soft flash around each fresh burst. */
        writeGlows(
            time: number,
            view: FireworkViewBasis,
            quads: FireworkQuadTarget,
        ) {
            basis = view;
            target = quads;
            written = 0;
            for (const { center, primary, shell } of prepared) {
                const age = time - shell.burstAt;
                if (
                    age < 0 ||
                    age > 1.4 ||
                    shell.kind === 'comet' ||
                    shell.kind === 'fountain'
                ) {
                    continue;
                }
                const strength =
                    Math.min(1, age / 0.06) *
                    Math.exp(-age * 3.4) *
                    (calm ? 0.12 : 0.3) *
                    (0.5 + shell.power) *
                    (shell.kind === 'mine' ? 0.3 : 1);
                const [x, y, z] = center;
                streak(
                    x,
                    y,
                    z,
                    x,
                    y,
                    z,
                    shell.size * (2.2 + age * 0.9),
                    primary.r * strength,
                    primary.g * strength,
                    primary.b * strength,
                );
            }
            return written;
        },
        /**
         * Light the sky throws on the garden. It swells and sinks over a
         * second instead of flashing, so a barrage becomes one steady glow.
         */
        readLight(time: number, light: FireworkLight) {
            let r = 0;
            let g = 0;
            let b = 0;
            let strength = 0;
            for (const { primary, shell } of prepared) {
                const age = time - shell.burstAt;
                if (age < 0 || age > 3.5) continue;
                const amount =
                    shell.power *
                    MathUtils.smoothstep(age, 0, 0.16) *
                    Math.exp(-age * (shell.kind === 'kamuro' ? 0.7 : 1.7));
                r += primary.r * amount;
                g += primary.g * amount;
                b += primary.b * amount;
                strength += amount;
            }
            const scale = strength > 0 ? 1 / strength : 0;
            light.r = r * scale;
            light.g = g * scale;
            light.b = b * scale;
            light.strength = 1 - Math.exp(-strength * 1.15);
            return light;
        },
    };
}

export type FireworkField = ReturnType<typeof createFireworkField>;
