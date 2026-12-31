import {
    type FireworkProgramme,
    resolveFireworkCue,
} from './fireworkProgramme';

/** Seconds at which a firework opens and is gone. */
export type FireworkBurst = Readonly<{ at: number; end: number }>;

/** WCAG 2.3.1 allows three flashes in a second, so no more may open. */
const mostPerSecond = 3;
/** Bursts of two programmes that open together add up to a larger flash. */
const smallestGapSeconds = 0.3;
/** The finale box alone has seven in the air. */
const mostAtOnce = 10;

/** What opens with a flash. A comet and a fountain only glow. */
export function getFireworkBursts({
    cues,
}: FireworkProgramme): readonly FireworkBurst[] {
    return cues
        .map(resolveFireworkCue)
        .filter(({ kind }) => kind !== 'comet' && kind !== 'fountain')
        .map(({ at, life }) => ({ at, end: at + life }));
}

/** The same bursts for a programme that is this many seconds in. */
export function shiftFireworkBursts(
    bursts: readonly FireworkBurst[],
    seconds: number,
): readonly FireworkBurst[] {
    return bursts.map(({ at, end }) => ({
        at: at - seconds,
        end: end - seconds,
    }));
}

/**
 * Whether a programme that starts now keeps its bursts apart from those of
 * the programmes that already play. Everything is known ahead, so whatever
 * a player lights, and however fast, the sky never gets too busy.
 */
export function canJoinFireworks(
    next: readonly FireworkBurst[],
    playing: readonly FireworkBurst[],
) {
    const apart = next.every(({ at }) =>
        playing.every((other) => Math.abs(other.at - at) >= smallestGapSeconds),
    );
    if (!apart) return false;
    const all = [...next, ...playing];
    return all.every(({ at }) => {
        // What was dense a while ago is over.
        if (at <= -1) return true;
        let opening = 0;
        let burning = 0;
        for (const other of all) {
            if (other.at >= at && other.at < at + 1) opening += 1;
            if (other.at <= at && other.end > at) burning += 1;
        }
        return opening <= mostPerSecond && burning <= mostAtOnce;
    });
}

/** When each of several copies starts if all are lit in one moment. */
export function spreadFireworks(programme: FireworkProgramme, count: number) {
    const bursts = getFireworkBursts(programme);
    const starts: number[] = [];
    let playing: readonly FireworkBurst[] = [];
    let start = 0;
    while (starts.length < count) {
        if (canJoinFireworks(bursts, shiftFireworkBursts(playing, start))) {
            starts.push(start);
            playing = [...playing, ...shiftFireworkBursts(bursts, -start)];
        }
        start += 0.05;
    }
    return starts;
}
