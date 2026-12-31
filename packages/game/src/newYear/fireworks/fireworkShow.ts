import type { FireworkShapeName } from './fireworkShapes';

export type FireworkKind =
    | 'peony'
    | 'chrysanthemum'
    | 'willow'
    | 'palm'
    | 'ring'
    | 'saturn'
    | 'crossette'
    | 'crackle'
    | 'strobe'
    | 'shape'
    | 'kamuro'
    | 'comet'
    | 'mine'
    | 'fountain';

/**
 * One firework. Angles are seen from the viewer: azimuth 0 is straight
 * ahead and grows to the right, elevation 0 is the horizon.
 */
export type FireworkShell = {
    id: number;
    kind: FireworkKind;
    /** Seconds from the start of the show to the burst. */
    burstAt: number;
    /** How long the rocket climbs before it. 0 starts on the ground. */
    launchSeconds: number;
    azimuth: number;
    elevation: number;
    distance: number;
    /** Radius of the full burst, in garden tiles. */
    size: number;
    /** Burns longer than its kind usually does. */
    lifeSeconds?: number;
    colors: readonly [string, string];
    shape?: FireworkShapeName;
    /** 0 to 1: how loud it is and how far its light reaches. */
    power: number;
    seed: number;
};

/** The show runs one minute, its last embers included. */
export const fireworkShowSeconds = 60;
/** When the finale's big shell opens. */
export const fireworkFinaleAt = 51.5;

const palette = {
    red: '#ff2d20',
    orange: '#ff7a14',
    gold: '#ffb41f',
    green: '#3fdc3a',
    mint: '#35eebc',
    sky: '#2f9dff',
    violet: '#9a5cff',
    pink: '#ff4b8d',
    cream: '#ffe2a0',
    white: '#cfdcff',
} as const;

type ShellOptions = Partial<
    Pick<
        FireworkShell,
        | 'colors'
        | 'distance'
        | 'launchSeconds'
        | 'lifeSeconds'
        | 'power'
        | 'shape'
        | 'size'
    >
>;

const kindDefaults: Record<
    FireworkKind,
    Pick<FireworkShell, 'distance' | 'launchSeconds' | 'power' | 'size'>
> = {
    peony: { distance: 62, launchSeconds: 1.5, power: 0.55, size: 18 },
    chrysanthemum: { distance: 64, launchSeconds: 1.6, power: 0.6, size: 21 },
    willow: { distance: 66, launchSeconds: 1.8, power: 0.6, size: 21 },
    palm: { distance: 60, launchSeconds: 1.6, power: 0.6, size: 21 },
    ring: { distance: 60, launchSeconds: 1.4, power: 0.45, size: 16 },
    saturn: { distance: 62, launchSeconds: 1.5, power: 0.55, size: 18 },
    crossette: { distance: 60, launchSeconds: 1.4, power: 0.5, size: 18 },
    crackle: { distance: 60, launchSeconds: 1.5, power: 0.55, size: 18 },
    strobe: { distance: 64, launchSeconds: 1.6, power: 0.45, size: 20 },
    shape: { distance: 62, launchSeconds: 1.7, power: 0.6, size: 18 },
    kamuro: { distance: 74, launchSeconds: 2.3, power: 1, size: 38 },
    comet: { distance: 46, launchSeconds: 0, power: 0.18, size: 24 },
    mine: { distance: 46, launchSeconds: 0, power: 0.35, size: 20 },
    fountain: { distance: 40, launchSeconds: 0, power: 0.12, size: 9 },
};

/** Seconds from the burst until nothing of the firework is left. */
const fireworkLifeSeconds: Record<FireworkKind, number> = {
    peony: 2.3,
    chrysanthemum: 2.9,
    willow: 4.8,
    palm: 3.2,
    ring: 2.5,
    saturn: 2.6,
    crossette: 2.4,
    crackle: 3.1,
    strobe: 4,
    shape: 3.8,
    kamuro: 7.4,
    comet: 2.3,
    mine: 2.4,
    fountain: 7,
};

/**
 * Writes the one-minute show. It is the same every time, so everyone sees
 * one show and a test can check its shape:
 *
 *   0 – 8    opening: single shells, one after another
 *   8 – 16   colour: rings, palms and crackle, also behind the viewer
 *  16 – 29   from the bed: heart, carrot, tomato, leaf and sunflower
 *  29 – 33   gold: willows over fountains
 *  33 – 38   tempo: a fan of comets, mines, crossettes and crackle
 *  38 – 60   finale: barrages, one held breath, the big shell and 2027
 *
 * The firework boxes look like the first shell of each kind here.
 */
export function createFireworkShow(): FireworkShell[] {
    const shells: FireworkShell[] = [];
    const add = (
        kind: FireworkKind,
        burstAt: number,
        azimuth: number,
        elevation: number,
        options: ShellOptions = {},
    ) => {
        const id = shells.length;
        shells.push({
            id,
            kind,
            burstAt,
            azimuth,
            elevation,
            colors: [palette.gold, palette.cream],
            ...kindDefaults[kind],
            ...options,
            seed: 20_270 + id * 7_919,
        });
    };
    const { red, orange, gold, green, mint, sky, violet, pink, cream, white } =
        palette;

    // Opening
    add('peony', 1.6, 0, 28, { colors: [gold, cream], size: 19.5 });
    add('comet', 3, -16, 0, { colors: [gold, cream] });
    add('comet', 3.3, 16, 0, { colors: [gold, cream] });
    add('peony', 4.2, -17, 27, { colors: [red, gold] });
    add('peony', 5.4, 16, 29, { colors: [sky, white] });
    add('chrysanthemum', 6.8, 2, 31, { colors: [green, gold] });

    // Colour
    add('ring', 8.4, -15, 27, { colors: [mint, mint] });
    add('ring', 8.8, 15, 27, { colors: [pink, pink] });
    add('saturn', 10, 0, 31, { colors: [orange, sky] });
    add('palm', 11.6, -19, 28, { colors: [gold, orange] });
    add('palm', 12.2, 19, 28, { colors: [gold, orange] });
    add('peony', 12.8, 172, 29, { colors: [pink, gold], size: 21 });
    add('peony', 13.3, -118, 28, { colors: [sky, mint], size: 21 });
    add('peony', 13.8, 116, 28, { colors: [green, cream], size: 21 });
    add('crackle', 14.2, 0, 27, { colors: [orange, cream], size: 19.5 });

    // From the bed: carrot and tomato side by side, the others alone
    add('shape', 16.8, 0, 28, { shape: 'heart', size: 18 });
    add('mine', 18.8, -20, 0, { colors: [green, gold] });
    add('mine', 18.8, 20, 0, { colors: [green, gold] });
    add('shape', 20.2, -14, 28, { shape: 'carrot' });
    add('shape', 21.6, 14, 28, { shape: 'tomato', size: 15 });
    add('shape', 24.4, 0, 30, { shape: 'leaf', size: 19 });
    add('shape', 27.4, 0, 29, { shape: 'sunflower', size: 22.5 });

    // Gold: the fountains burn down before the comets, whose sparks would
    // flicker too much together with theirs
    for (const [index, azimuth] of [-26, -9, 9, 26].entries()) {
        add('fountain', 26.4 + index * 0.3, azimuth, 0, {
            colors: [orange, gold],
        });
    }
    add('strobe', 29.8, -24, 31, { colors: [cream, white] });
    add('strobe', 30.3, 24, 31, { colors: [cream, white] });
    add('willow', 31, 0, 32, { colors: [gold, orange], size: 25.5 });
    add('willow', 32.2, -18, 30, { colors: [gold, cream] });
    add('willow', 32.9, 18, 30, { colors: [gold, cream] });

    // Tempo
    const fan = [-28, -20, -12, -4, 4, 12, 20, 28];
    const fanColors = [red, orange, gold, green, mint, sky, violet, pink];
    for (const [index, azimuth] of fan.entries()) {
        add('comet', 33.9 + index * 0.17, azimuth, 0, {
            colors: [fanColors[index] ?? gold, white],
        });
    }
    add('crossette', 35.1, 0, 30, { colors: [gold, sky] });
    for (const [index, azimuth] of [-24, 24, 0].entries()) {
        add('mine', 35.6 + index * 0.4, azimuth, 0, {
            colors: [fanColors[index * 2 + 1] ?? sky, gold],
        });
    }
    add('crossette', 36.6, -15, 28, { colors: [mint, pink] });
    add('crossette', 37.1, 15, 28, { colors: [pink, mint] });
    add('crackle', 37.8, 0, 31, { colors: [sky, white], size: 21 });

    // Finale: barrages that come faster and faster
    const barrageKinds = ['peony', 'ring', 'chrysanthemum', 'saturn'] as const;
    let at = 38.4;
    for (let index = 0; index < 22; index += 1) {
        const side = index % 2 === 0 ? -1 : 1;
        add(
            barrageKinds[index % barrageKinds.length] ?? 'peony',
            at,
            side * (5 + ((index * 7) % 26)),
            24 + ((index * 5) % 9),
            {
                colors: [
                    fanColors[(index * 3) % fanColors.length] ?? gold,
                    fanColors[(index * 5 + 2) % fanColors.length] ?? cream,
                ],
                launchSeconds: 1.2,
                size: 17 + (index % 4) * 1.8,
            },
        );
        at += Math.max(0.46, 0.62 - index * 0.016);
    }
    for (const [index, azimuth] of fan.entries()) {
        add('comet', 46.4 + index * 0.06, azimuth, 0, {
            colors: [gold, white],
        });
    }
    // The willow it all leads to fills the sky. When its middle has cleared,
    // the year lights up in there and stays until the gold comes down.
    add('kamuro', fireworkFinaleAt, 0, 26, { colors: [gold, orange] });
    add('shape', fireworkFinaleAt + 2, 0, 27, {
        shape: 'year',
        size: 23,
        distance: 60,
        launchSeconds: 0,
        lifeSeconds: 5,
        power: 0.7,
    });
    add('kamuro', fireworkFinaleAt + 0.35, 150, 30, {
        colors: [gold, cream],
        launchSeconds: 2.3,
        power: 0.4,
        size: 32,
    });
    for (const side of [-1, 1]) {
        add('mine', fireworkFinaleAt + 0.1, side * 20, 0, {
            colors: [gold, white],
            size: 20,
        });
        add('chrysanthemum', fireworkFinaleAt + 0.8, side * 34, 27, {
            colors: [side < 0 ? pink : mint, gold],
            launchSeconds: 1.3,
            power: 0.4,
        });
        add('crackle', fireworkFinaleAt + 2.6, side * 31, 13, {
            colors: [cream, gold],
            launchSeconds: 1.3,
            power: 0.2,
        });
    }

    return shells.sort((left, right) => left.burstAt - right.burstAt);
}

export function getFireworkLife(shell: FireworkShell) {
    return shell.lifeSeconds ?? fireworkLifeSeconds[shell.kind];
}

export function getFireworkEnd(shell: FireworkShell) {
    return shell.burstAt + getFireworkLife(shell);
}

export type FireworkSound = 'launch' | 'burst' | 'crackle' | 'finale';

export type FireworkSoundCue = {
    at: number;
    sound: FireworkSound;
    volume: number;
    variant: number;
};

/** Sound reaches the viewer a little after the light. */
const soundDelaySeconds = 0.14;
const minimumBurstGapSeconds = 0.16;

/** What to play and when, thinned so a barrage never turns into noise. */
export function getFireworkSoundCues(
    shells: readonly FireworkShell[],
): FireworkSoundCue[] {
    const cues: FireworkSoundCue[] = [];
    let lastBurst = Number.NEGATIVE_INFINITY;
    let lastLaunch = Number.NEGATIVE_INFINITY;
    for (const shell of shells) {
        const behind = Math.abs(shell.azimuth) > 90 ? 0.6 : 1;
        if (shell.kind === 'kamuro' && shell.power === 1) {
            cues.push({
                at: shell.burstAt + soundDelaySeconds,
                sound: 'finale',
                variant: 0,
                volume: 1,
            });
            lastBurst = shell.burstAt;
        } else if (
            shell.kind !== 'comet' &&
            shell.kind !== 'fountain' &&
            shell.burstAt - lastBurst >= minimumBurstGapSeconds
        ) {
            cues.push({
                at: shell.burstAt + soundDelaySeconds,
                sound: 'burst',
                variant: shell.id,
                volume: (0.35 + shell.power * 0.6) * behind,
            });
            lastBurst = shell.burstAt;
        }
        if (shell.kind === 'crackle' || shell.kind === 'kamuro') {
            cues.push({
                at: shell.burstAt + (shell.kind === 'kamuro' ? 2.4 : 1.3),
                sound: 'crackle',
                variant: shell.id,
                volume: 0.7 * behind,
            });
        }
        const launchAt =
            shell.kind === 'comet' || shell.kind === 'mine'
                ? shell.burstAt
                : shell.launchSeconds > 0
                  ? shell.burstAt - shell.launchSeconds
                  : null;
        if (launchAt !== null && launchAt - lastLaunch >= 0.4) {
            cues.push({
                at: Math.max(0, launchAt),
                sound: 'launch',
                variant: shell.id,
                volume: 0.5 * behind,
            });
            lastLaunch = launchAt;
        }
    }
    return cues.sort((left, right) => left.at - right.at);
}
