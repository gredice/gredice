import type {
    FireworkSound,
    FireworkSoundCue,
} from '../newYear/fireworks/fireworkShow';

const files: Record<FireworkSound, readonly string[]> = {
    burst: [
        'firework-burst-v1-1',
        'firework-burst-v1-2',
        'firework-burst-v1-3',
    ],
    crackle: ['firework-crackle-v1-1', 'firework-crackle-v1-2'],
    finale: ['firework-finale-v1'],
    launch: ['firework-launch-v1-1', 'firework-launch-v1-2'],
};

/** Closest two sounds of one kind may be, however many programmes play. */
const shortestGapSeconds: Record<FireworkSound, number> = {
    burst: 0.16,
    crackle: 0.6,
    finale: 2,
    launch: 0.4,
};
/** Later than this, a sound no longer belongs to what is on the screen. */
const latestCueSeconds = 0.25;
const latestPlayMs = 160;

export type PlayFireworkSound = (
    file: string,
    options: {
        maxDelayMs?: number;
        queueWhenLocked: boolean;
        signal: AbortSignal;
        volume: number;
    },
) => void;

/** The sounds of every programme that plays, thinned as one. */
export function createFireworkSound(play: PlayFireworkSound) {
    const abort = new AbortController();
    const { signal } = abort;
    const lastPlayed = new Map<FireworkSound, number>();
    return {
        /** Loads every sound ahead, so the first burst is not silent. */
        warm() {
            for (const file of Object.values(files).flat()) {
                play(file, { queueWhenLocked: false, signal, volume: 0 });
            }
        },
        /** `late` is how long ago the cue was, `now` a clock of the scene. */
        cue(
            { sound, variant, volume }: FireworkSoundCue,
            { late, now, share }: { late: number; now: number; share: number },
        ) {
            if (late > latestCueSeconds) return;
            const last = lastPlayed.get(sound) ?? Number.NEGATIVE_INFINITY;
            if (now - last < shortestGapSeconds[sound]) return;
            lastPlayed.set(sound, now);
            const names = files[sound];
            const file = names[variant % names.length];
            if (!file) return;
            play(file, {
                maxDelayMs: latestPlayMs,
                queueWhenLocked: false,
                signal,
                volume: volume * share,
            });
        },
        stop() {
            abort.abort();
        },
    };
}

export type FireworkSoundPlayer = ReturnType<typeof createFireworkSound>;
