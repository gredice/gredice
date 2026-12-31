import type { FireworkSoundCue } from '../fireworks/fireworkShow';
import type { NewYearShowState, NewYearShowStore } from '../newYearShowStore';

const variants = {
    burst: [
        'firework-burst-v1-1',
        'firework-burst-v1-2',
        'firework-burst-v1-3',
    ],
    crackle: ['firework-crackle-v1-1', 'firework-crackle-v1-2'],
    finale: ['firework-finale-v1'],
    launch: ['firework-launch-v1-1', 'firework-launch-v1-2'],
} as const;
const countdownTick = 'new-year-countdown-tick-v1';
const countdownGo = 'new-year-countdown-go-v1';
const everySound = [
    countdownTick,
    countdownGo,
    ...Object.values(variants).flat(),
];

/** Later than this, a sound no longer belongs to what is on the screen. */
const latestCueSeconds = 0.25;
const latestPlayMs = 160;

type PlaySound = (
    name: string,
    options: {
        maxDelayMs?: number;
        queueWhenLocked: boolean;
        signal: AbortSignal;
        volume: number;
    },
) => void;

/**
 * Plays the show's sounds. The countdown follows the store, the same change
 * the number on the screen follows, so the two cannot drift apart.
 */
export function createNewYearShowSound({
    cues,
    play,
    store,
}: {
    cues: readonly FireworkSoundCue[];
    play: PlaySound;
    store: NewYearShowStore;
}) {
    const abort = new AbortController();
    const { signal } = abort;
    let next = 0;

    function playNow(name: string, volume: number) {
        play(name, {
            maxDelayMs: latestPlayMs,
            queueWhenLocked: false,
            signal,
            volume,
        });
    }

    function followCountdown(
        { count, stage }: NewYearShowState,
        previous: NewYearShowState,
    ) {
        if (stage === 'countdown' && count !== previous.count) {
            playNow(countdownTick, 0.8);
        } else if (stage === 'fireworks' && previous.stage === 'countdown') {
            playNow(countdownGo, 0.9);
        }
    }
    const unsubscribe = store.subscribe(followCountdown);

    return {
        /** Loads every sound ahead, so the first burst is not silent. */
        warm() {
            for (const name of everySound) {
                play(name, { queueWhenLocked: false, signal, volume: 0 });
            }
        },
        /** Seconds since the first firework. */
        update(time: number) {
            for (
                let cue = cues[next];
                cue && cue.at <= time;
                cue = cues[next]
            ) {
                next += 1;
                if (time - cue.at > latestCueSeconds) continue;
                const names = variants[cue.sound];
                playNow(names[cue.variant % names.length], cue.volume);
            }
        },
        stop() {
            unsubscribe();
            abort.abort();
        },
    };
}
