import type { Camera } from 'three';
import {
    createFireworkPlay,
    type FireworkPlay,
    type FireworkPoint,
} from './fireworkPlay';
import type { FireworkProgramme } from './fireworkProgramme';
import { createFireworkQuads, type FireworkLook } from './fireworkQuads';
import type { FireworkSoundPlayer } from './fireworkSound';
import {
    canJoinFireworks,
    type FireworkBurst,
    getFireworkBursts,
    shiftFireworkBursts,
} from './fireworkSpacing';
import { createFireworkView, readFireworkView } from './fireworkView';

export type FireworkRun = {
    id: number | string;
    points: Readonly<Record<string, FireworkPoint>>;
    programme: FireworkProgramme;
    /** Different stars for each run of the same programme. */
    seed?: number;
    /** The second to start from. */
    startAt?: number;
    /** Debug: stand still on that second. */
    hold?: boolean;
    /** Once, when its last ember is out. */
    onEnd?: () => void;
};

type ActiveRun = FireworkRun & {
    bursts: readonly FireworkBurst[];
    nextSound: number;
    /** Null while it waits for its turn. */
    play: FireworkPlay | null;
    seconds: number;
    waited: number;
};

/**
 * A longer gap than this between two frames is a sleeping laptop or a frozen
 * tab, not a slow frame. The fireworks wait for the viewer.
 */
const longestStepSeconds = 0.5;
/** Company costs each programme a few stars, for the eyes and the frame. */
const crowdShare = 0.3;
/** A box is a small show beside the one in the sky. */
const soundShare = 0.7;

/** Sparks on a launch point that waits its turn, so it never looks broken. */
const fuseEverySeconds = 5.5;
const fuse: FireworkProgramme = {
    cues: Array.from({ length: 30 }, (_, index) => ({
        at: index * fuseEverySeconds,
        effect: 'fountain' as const,
        scale: 0.3,
    })),
};

/**
 * Plays any number of programmes in one scene with two draws. One that is
 * over the limit, or whose bursts would crowd those in the air, waits in the
 * order it came, with a lit fuse.
 */
export function createFireworkStage({
    calm,
    capacity,
    density,
    limit,
    sound,
}: {
    calm: boolean;
    /** The most stars and trail pieces drawn at once. */
    capacity: number;
    /** Share of the stars to draw. */
    density: number;
    /** Programmes that may play at the same time. */
    limit: number;
    sound: FireworkSoundPlayer | null;
}) {
    const quads = createFireworkQuads(capacity);
    const view = createFireworkView();
    const runs = new Map<FireworkRun['id'], ActiveRun>();
    const fuses = new Map<FireworkRun['id'], FireworkPlay>();
    const stars = { count: 0, target: quads.stars.target };
    const glows = { count: 0, target: quads.glows.target };
    let clock = 0;

    function fits(run: ActiveRun) {
        const playing = [...runs.values()].flatMap(
            ({ bursts, play, seconds }) =>
                play ? shiftFireworkBursts(bursts, seconds) : [],
        );
        return playing.length === 0 || canJoinFireworks(run.bursts, playing);
    }

    function start(run: ActiveRun, playing: number) {
        fuses.delete(run.id);
        run.play = createFireworkPlay({
            calm,
            density: density / (1 + playing * crowdShare),
            points: run.points,
            programme: run.programme,
            seed: run.seed,
        });
        run.seconds = run.startAt ?? 0;
        while (
            (run.play.soundCues[run.nextSound]?.at ??
                Number.POSITIVE_INFINITY) < run.seconds
        ) {
            run.nextSound += 1;
        }
    }

    function playSounds(run: ActiveRun, play: FireworkPlay, share: number) {
        for (
            let cue = play.soundCues[run.nextSound];
            cue && cue.at <= run.seconds;
            cue = play.soundCues[run.nextSound]
        ) {
            run.nextSound += 1;
            const late = run.seconds - cue.at;
            sound?.cue(cue, { late, now: clock, share });
        }
    }

    function drawFuse(run: ActiveRun) {
        let play = fuses.get(run.id);
        if (!play) {
            play = createFireworkPlay({
                calm,
                density,
                points: run.points,
                programme: fuse,
                seed: run.seed,
            });
            fuses.set(run.id, play);
        }
        const time = run.waited % (fuseEverySeconds * fuse.cues.length);
        play.draw({ glows, look: quads.getLook(), stars, time, view });
    }

    return {
        group: quads.group,
        warm: quads.warm,
        /** Quads drawn in the last frame, for tests and measurements. */
        getStarCount: () => stars.count,
        isEmpty: () => runs.size === 0,
        /** Second each playing programme is at, to go on from later. */
        readProgress() {
            const progress = new Map<FireworkRun['id'], number>();
            for (const { id, play, seconds } of runs.values()) {
                if (play) progress.set(id, seconds);
            }
            return progress;
        },
        add(run: FireworkRun) {
            if (runs.has(run.id)) return;
            runs.set(run.id, {
                ...run,
                bursts: getFireworkBursts(run.programme),
                nextSound: 0,
                play: null,
                seconds: 0,
                waited: 0,
            });
        },
        remove(id: FireworkRun['id']) {
            runs.delete(id);
            fuses.delete(id);
        },
        /** Moves everything on by one frame and draws it for this camera. */
        update({
            camera,
            delta,
            look,
        }: {
            camera: Camera;
            delta: number;
            /** What suits the garden now. A change waits for a dark sky. */
            look: FireworkLook;
        }) {
            if (runs.size === 0 && stars.count + glows.count === 0) return;
            const step = Math.min(longestStepSeconds, Math.max(0, delta));
            clock += step;
            stars.count = 0;
            glows.count = 0;
            readFireworkView(camera, view);
            let playing = 0;
            for (const { play } of runs.values()) if (play) playing += 1;
            if (playing === 0) quads.setLook(look);
            const ended: ActiveRun[] = [];
            // The first in line goes first, or a big one might never start.
            let queued = false;
            for (const run of runs.values()) {
                // One that goes on from before has had its turn.
                const mayStart =
                    !run.play &&
                    playing < limit &&
                    (run.startAt !== undefined || (!queued && fits(run)));
                if (mayStart) {
                    start(run, playing);
                    playing += 1;
                } else if (run.play && !run.hold) {
                    run.seconds += step;
                }
                const { play } = run;
                if (!play) {
                    queued = true;
                    run.waited += step;
                    drawFuse(run);
                    continue;
                }
                if (run.seconds >= play.seconds) {
                    ended.push(run);
                    continue;
                }
                playSounds(run, play, soundShare / Math.sqrt(playing));
                play.draw({
                    glows,
                    look: quads.getLook(),
                    stars,
                    time: run.seconds,
                    view,
                });
            }
            quads.stars.show(stars.count);
            quads.glows.show(glows.count);
            for (const run of ended) {
                runs.delete(run.id);
                run.onEnd?.();
            }
        },
        dispose() {
            sound?.stop();
            runs.clear();
            fuses.clear();
            quads.dispose();
        },
    };
}

export type FireworkStage = ReturnType<typeof createFireworkStage>;
