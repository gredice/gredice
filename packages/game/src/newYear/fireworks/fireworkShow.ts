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

/** The show runs two minutes, its last embers included. */
export const fireworkShowSeconds = 120;
/** When the finale's big shell opens. */
export const fireworkFinaleAt = 111.5;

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
 * Writes the two-minute show. It is the same every time, so everyone sees
 * one show and a test can check its shape:
 *
 *   0 – 16   opening: single shells, one after another
 *  16 – 38   colour: rings, palms and trails in pairs
 *  38 – 60   from the bed: heart, carrot, tomato, leaf and sunflower
 *  60 – 78   gold: willows over fountains, quiet and slow
 *  78 – 98   tempo: fans of comets, mines, crossettes and crackle
 *  98 – 120  finale: barrages, one held breath, the big shell and 2027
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
    add('comet', 3.4, -16, 0, { colors: [gold, cream] });
    add('comet', 3.7, 16, 0, { colors: [gold, cream] });
    add('peony', 5.2, -17, 27, { colors: [red, gold] });
    add('peony', 6.6, 16, 29, { colors: [sky, white] });
    add('chrysanthemum', 8.6, 2, 31, { colors: [green, gold] });
    add('peony', 10.4, -48, 27, { colors: [violet, pink] });
    add('peony', 10.9, 47, 28, { colors: [mint, sky] });
    add('chrysanthemum', 12.6, -10, 30, { colors: [pink, white] });
    add('saturn', 14.4, 13, 28, { colors: [orange, sky] });

    // Colour
    add('ring', 17, -15, 27, { colors: [mint, mint] });
    add('ring', 17.4, 15, 27, { colors: [pink, pink] });
    add('saturn', 19.2, 0, 31, { colors: [violet, gold] });
    add('palm', 21.4, -19, 28, { colors: [gold, orange] });
    add('palm', 22, 19, 28, { colors: [gold, orange] });
    add('chrysanthemum', 24, 0, 29, { colors: [sky, white], size: 22.5 });
    add('peony', 25.6, -34, 26, { colors: [red, orange] });
    add('peony', 26, 34, 26, { colors: [red, orange] });
    add('ring', 27.4, -7, 32, { colors: [gold, gold], size: 13.5 });
    add('ring', 27.7, 7, 32, { colors: [green, green], size: 13.5 });
    add('crackle', 29.4, 0, 27, { colors: [orange, cream], size: 19.5 });
    add('peony', 31.2, 172, 29, { colors: [pink, gold], size: 21 });
    add('peony', 31.8, -118, 28, { colors: [sky, mint], size: 21 });
    add('peony', 32.4, 116, 28, { colors: [green, cream], size: 21 });
    add('saturn', 33.4, -14, 30, { colors: [pink, violet] });
    add('chrysanthemum', 34.8, 14, 30, { colors: [red, gold] });
    add('palm', 36.6, 0, 30, { colors: [mint, white], size: 24 });

    // From the bed
    add('shape', 39.6, 0, 28, { shape: 'heart', size: 18 });
    add('mine', 42.2, -20, 0, { colors: [green, gold] });
    add('mine', 42.2, 20, 0, { colors: [green, gold] });
    add('shape', 43.8, -14, 28, { shape: 'carrot' });
    add('shape', 45.8, 14, 28, { shape: 'tomato', size: 15 });
    add('peony', 48.2, -40, 27, { colors: [red, green] });
    add('peony', 48.7, 40, 27, { colors: [orange, green] });
    add('shape', 50.2, 0, 30, { shape: 'leaf', size: 19 });
    add('ring', 52.6, -20, 26, { colors: [green, green], size: 13.5 });
    add('ring', 52.9, 20, 26, { colors: [gold, gold], size: 13.5 });
    add('shape', 55, 0, 29, { shape: 'sunflower', size: 22.5 });
    add('strobe', 57.4, -22, 31, { colors: [cream, white] });
    add('strobe', 58, 22, 31, { colors: [cream, white] });

    // Gold
    for (const [index, azimuth] of [-26, -9, 9, 26].entries()) {
        add('fountain', 60.4 + index * 0.35, azimuth, 0, {
            colors: [orange, gold],
        });
    }
    add('willow', 62.4, 0, 32, { colors: [gold, orange], size: 25.5 });
    add('willow', 65.6, -18, 30, { colors: [gold, cream] });
    add('willow', 66.6, 18, 30, { colors: [gold, cream] });
    for (const [index, azimuth] of [-18, 0, 18].entries()) {
        add('fountain', 68.4 + index * 0.4, azimuth, 0, {
            colors: [sky, mint],
        });
    }
    add('willow', 70.2, 0, 30, { colors: [mint, white], size: 24 });
    add('willow', 71.6, -70, 30, { colors: [gold, orange], size: 24 });
    add('willow', 72.2, 70, 30, { colors: [gold, orange], size: 24 });
    add('strobe', 74, 0, 32, { colors: [white, cream], size: 24 });
    add('willow', 75.6, -12, 28, { colors: [pink, gold] });
    add('willow', 76.4, 12, 28, { colors: [violet, gold] });

    // Tempo
    const fan = [-28, -20, -12, -4, 4, 12, 20, 28];
    const fanColors = [red, orange, gold, green, mint, sky, violet, pink];
    for (const [index, azimuth] of fan.entries()) {
        const color = fanColors[index] ?? gold;
        add('comet', 78.6 + index * 0.17, azimuth, 0, {
            colors: [color, white],
        });
        add('comet', 81 + index * 0.17, -azimuth, 0, {
            colors: [color, white],
        });
    }
    add('crossette', 80.4, 0, 30, { colors: [gold, sky] });
    add('crossette', 83, -15, 28, { colors: [mint, pink] });
    add('crossette', 83.7, 15, 28, { colors: [pink, mint] });
    add('crackle', 85.4, 0, 31, { colors: [red, gold], size: 21 });
    for (const [index, azimuth] of [-24, 24, -12, 12, 0].entries()) {
        add('mine', 87 + index * 0.45, azimuth, 0, {
            colors: [fanColors[index * 2 - 1] ?? sky, gold],
        });
    }
    add('saturn', 89.6, -17, 30, { colors: [sky, gold] });
    add('saturn', 90.1, 17, 30, { colors: [gold, sky] });
    add('palm', 91.6, 0, 31, { colors: [red, gold], size: 24 });
    add('peony', 92.6, -52, 28, { colors: [mint, violet], size: 21 });
    add('peony', 93, 52, 28, { colors: [violet, mint], size: 21 });
    add('crackle', 94.2, -13, 28, { colors: [gold, white] });
    add('crackle', 94.9, 13, 28, { colors: [gold, white] });
    add('crossette', 96.2, 0, 31, { colors: [orange, green], size: 21 });

    // Finale: barrages that come faster and faster
    const barrageKinds = ['peony', 'ring', 'chrysanthemum', 'saturn'] as const;
    let at = 98.4;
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
        add('comet', 106.4 + index * 0.06, azimuth, 0, {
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
