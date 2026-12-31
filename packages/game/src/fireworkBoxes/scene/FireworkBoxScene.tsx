import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getFireworkQuality } from '../../fireworks/fireworkQuality';
import { createFireworkSound } from '../../fireworks/fireworkSound';
import { spreadFireworks } from '../../fireworks/fireworkSpacing';
import {
    createFireworkStage,
    type FireworkStage,
} from '../../fireworks/fireworkStage';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { GameQualityProfile } from '../../scene/gameQuality';
import { useSceneFrame } from '../../scene/SceneFrameProvider';
import {
    sceneFrameRates,
    useSceneRenderRequest,
    useSceneRuntimeVisibility,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import { visualDayNightTimes } from '../../scene/visualDayNight';
import { useGameState, useGameStateStore } from '../../useGameState';
import {
    type FireworkDebugRequest,
    getFireworkDebugProgramme,
} from '../fireworkBoxDebug';
import { useFireworkBoxLaunchStore } from '../fireworkBoxLaunchStore';
import { fireworkBoxProgrammes } from '../fireworkBoxProgrammes';

export type FireworkBoxSceneProps = {
    debug?: FireworkDebugRequest;
    noSound?: boolean;
    quality: GameQualityProfile;
    reducedMotion?: boolean;
};

/**
 * The sky stays bright pink and lilac for a while after sunset, and a soft
 * glow is lost on it. Stars glow from late dusk to early dawn.
 */
const glowFrom = 0.85;
const glowUntil = visualDayNightTimes.dawnLightStart;

/**
 * Draws and plays the boxes that are lit. Loaded with the first one, and
 * kept afterwards, so the second box does not compile its shader again.
 */
export function FireworkBoxScene({
    debug,
    noSound = false,
    quality,
    reducedMotion,
}: FireworkBoxSceneProps) {
    const scene = useThree((state) => state.scene);
    const gameStore = useGameStateStore();
    const launchStore = useFireworkBoxLaunchStore();
    const requestRender = useSceneRenderRequest();
    const { subscribeRuntimeVisibility } = useSceneRuntimeVisibility();
    const prefersReducedMotion = usePrefersReducedMotion();
    const calm = reducedMotion ?? prefersReducedMotion;
    const [firing, setFiring] = useState(false);
    const dark = useGameState(
        ({ timeOfDay }) => timeOfDay > glowFrom || timeOfDay < glowUntil,
    );
    const stageRef = useRef<FireworkStage>(null);
    // The same stage, for the debug fireworks to move to a new one.
    const [stage, setStage] = useState<FireworkStage | null>(null);
    const debugRef = useRef<{
        over: Set<string>;
        request: FireworkDebugRequest;
    }>(null);
    const lastFrameRef = useRef<number | null>(null);
    // A new quality setting, or a visit to another page, builds the stage
    // again. The boxes go on from where they were.
    const progressRef = useRef(new Map<number | string, number>());
    const { capacity, density, limit } = getFireworkQuality(quality);

    useLayoutEffect(() => {
        const { appBaseUrl, audio } = gameStore.getState();
        const sound = noSound
            ? null
            : createFireworkSound((file, options) => {
                  void audio.playOneShot(
                      'effects',
                      `${appBaseUrl}/assets/sounds/${file}.wav`,
                      options,
                  );
              });
        sound?.warm();
        const stage = createFireworkStage({
            calm,
            capacity,
            density,
            limit,
            sound,
        });
        stageRef.current = stage;
        setStage(stage);
        scene.add(stage.group);
        stage.warm();

        const followed = new Set<number>();
        function follow() {
            const { finish, launches } = launchStore.getState();
            for (const id of followed) {
                if (launches.some((launch) => launch.id === id)) continue;
                followed.delete(id);
                stage.remove(id);
            }
            for (const { box, id, position } of launches) {
                if (followed.has(id)) continue;
                followed.add(id);
                stage.add({
                    id,
                    onEnd: () => finish(id),
                    points: { box: position },
                    programme: fireworkBoxProgrammes[box],
                    seed: id,
                    startAt: progressRef.current.get(id),
                });
                setFiring(true);
            }
            requestRender('firework-boxes');
        }
        follow();
        const unsubscribe = launchStore.subscribe(follow);
        return () => {
            unsubscribe();
            progressRef.current = stage.readProgress();
            stageRef.current = null;
            stage.dispose();
        };
    }, [
        calm,
        capacity,
        density,
        gameStore,
        launchStore,
        limit,
        noSound,
        requestRender,
        scene,
    ]);

    useEffect(
        () =>
            // Time in a hidden tab does not count.
            subscribeRuntimeVisibility(() => {
                lastFrameRef.current = null;
            }),
        [subscribeRuntimeVisibility],
    );

    useEffect(() => {
        if (!debug || !stage) return;
        const { at = 0, hold = false, play, positions, run } = debug;
        const programme = getFireworkDebugProgramme(play);
        const ids = positions.map((_, index) => `debug:${run}:${index}`);
        // As far apart as if all were lit at once.
        const starts = spreadFireworks(programme, positions.length);
        // On a new stage the same request goes on, and what is over stays over.
        const before =
            debugRef.current?.request === debug ? debugRef.current : null;
        const over = before?.over ?? new Set<string>();
        debugRef.current = { over, request: debug };
        for (const [index, position] of positions.entries()) {
            const id = ids[index];
            const seconds =
                (before && progressRef.current.get(id)) ?? at - starts[index];
            if (over.has(id) || (hold && seconds < 0)) continue;
            stage.add({
                hold,
                id,
                onEnd: () => over.add(id),
                points: { box: position },
                programme,
                seed: index + 1,
                startAt: seconds < 0 ? undefined : seconds,
            });
        }
        if (!hold) setFiring(true);
        requestRender('firework-debug', 2);
        return () => {
            for (const id of ids) stage.remove(id);
            requestRender('firework-debug');
        };
    }, [debug, requestRender, stage]);

    useSceneTimeInvalidation(
        'firework-boxes',
        firing,
        sceneFrameRates.interactive,
    );
    useSceneFrame(({ camera }) => {
        const stage = stageRef.current;
        if (!stage) return;
        const now = performance.now() / 1_000;
        const delta =
            lastFrameRef.current === null ? 0 : now - lastFrameRef.current;
        lastFrameRef.current = now;
        stage.update({ camera, delta, look: dark ? 'glow' : 'paint' });
        if (firing && stage.isEmpty()) {
            lastFrameRef.current = null;
            setFiring(false);
        }
    });

    return null;
}
