import type { BlockData } from '@gredice/client';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { GameBackgroundPaletteKey } from '../../scene/backgroundPalettes';
import type { GameQualityProfile } from '../../scene/gameQuality';
import {
    sceneFrameRates,
    useSceneFixedTimeSeconds,
    useSceneRuntimeVisibility,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import { useSceneFrameJob } from '../../scene/useSceneFrameJob';
import type { Stack } from '../../types/Stack';
import { useGameStateStore } from '../../useGameState';
import { useRemoveRaisedBedCloseupParam } from '../../useRaisedBedCloseup';
import { useRaisedBedCloseupParams } from '../../useUrlState';
import { useNewYearShow, useNewYearShowStore } from '../newYearShowStore';
import { getFireworkDensity } from './newYearFireworkMeshes';
import { type NewYearShowRun, startNewYearShow } from './startNewYearShow';

/** Before plants, rain and the ground, which read the camera this frame. */
const framePriority = 100;

type NewYearShowSceneProps = {
    blockData: BlockData[] | null | undefined;
    gardenId: number | undefined;
    gardenPalette: GameBackgroundPaletteKey | null | undefined;
    noSound?: boolean;
    qualityProfile: GameQualityProfile;
    /** Lying snow of a scene that brings its own weather. */
    snowAccumulation?: number;
    stacks: Stack[] | undefined;
};

/**
 * The New Year fireworks as seen from the ground of the garden. Mounted
 * while a show runs, inside the garden's own scene.
 */
export function NewYearShowScene(props: NewYearShowSceneProps) {
    const getRoot = useThree((state) => state.get);
    const gameStore = useGameStateStore();
    const showStore = useNewYearShowStore();
    const still = useSceneFixedTimeSeconds() !== undefined;
    const { subscribeRuntimeVisibility } = useSceneRuntimeVisibility();
    const { mutate: removeCloseupParam } = useRemoveRaisedBedCloseupParam();
    const [{ gredica, 'gredica-id': bedId }] = useRaisedBedCloseupParams();
    const finished = useNewYearShow((state) => state.stage === 'finished');
    const [startedIn] = useState({
        gardenId: props.gardenId,
        gardenPalette: props.gardenPalette,
    });
    // The show keeps what it started with. A new quality setting or an edit
    // from another device must not start the arrival again.
    const latest = useRef({ ...props, closeupOpen: false, removeCloseupParam });
    latest.current = {
        ...props,
        closeupOpen: gredica !== null || bedId !== null,
        removeCloseupParam,
    };
    const runRef = useRef<NewYearShowRun>(null);

    useLayoutEffect(() => {
        const {
            blockData,
            closeupOpen,
            noSound = false,
            qualityProfile,
            removeCloseupParam: closeRaisedBed,
            snowAccumulation,
            stacks,
        } = latest.current;
        if (closeupOpen) void closeRaisedBed();
        const run = startNewYearShow({
            blockData,
            density: getFireworkDensity(qualityProfile),
            gameStore,
            getRoot,
            noSound,
            readGardenPalette: () =>
                latest.current.gardenId === startedIn.gardenId &&
                latest.current.gardenPalette === startedIn.gardenPalette
                    ? null
                    : latest.current.gardenPalette,
            reducedMotion: readReducedMotion(),
            showStore,
            snowAccumulation,
            stacks,
            still,
        });
        runRef.current = run;
        return () => {
            runRef.current = null;
            run.stop();
        };
    }, [gameStore, getRoot, showStore, startedIn, still]);

    useEffect(
        () =>
            subscribeRuntimeVisibility((visible) => {
                if (!visible) runRef.current?.pause();
            }),
        [subscribeRuntimeVisibility],
    );

    // Afterwards the twinkling stars keep the frames they need themselves.
    useSceneTimeInvalidation(
        'new-year-show',
        !finished,
        sceneFrameRates.interactive,
    );
    useSceneFrameJob((_, delta) => runRef.current?.update(delta), {
        priority: framePriority,
    });

    return null;
}
