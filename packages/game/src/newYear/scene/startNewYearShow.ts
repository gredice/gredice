import type { BlockData } from '@gredice/client';
import type { RootState } from '@react-three/fiber';
import { AmbientLight, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { getCameraSnapshots } from '../../controls/cameraSnapshots';
import { createGardenAvatarCollisionWorld } from '../../entities/avatar/gardenAvatarMovement';
import type { GameBackgroundPaletteKey } from '../../scene/backgroundPalettes';
import {
    createGardenFootprintBlockLookup,
    resolveGardenFootprintVolumes,
} from '../../scene/weather/gardenFootprint';
import type { Stack } from '../../types/Stack';
import type { GameStateStore } from '../../useGameState';
import {
    createFireworkShow,
    fireworkShowSeconds,
    getFireworkSoundCues,
} from '../fireworks/fireworkShow';
import type { NewYearShowStore } from '../newYearShowStore';
import {
    newYearArrivalFlightSeconds,
    newYearFireworksStartAt,
} from '../newYearShowTimeline';
import { createNewYearFireworkMeshes } from './newYearFireworkMeshes';
import {
    createNewYearGardenLight,
    type NewYearGardenLight,
} from './newYearGardenLight';
import { startNewYearNight } from './newYearNight';
import { createNewYearNightVeil } from './newYearNightVeil';
import {
    createNewYearShowCamera,
    getNewYearShowSpread,
    resizeWaitingOverview,
} from './newYearShowCamera';
import { getNewYearShowClock } from './newYearShowClock';
import { createNewYearShowSound } from './newYearShowSound';
import { findNewYearView, newYearEyeHeight } from './newYearStandingPoint';

/** Loading a shader or a buffer goes unnoticed once the camera rests. */
const warmUpAt = newYearArrivalFlightSeconds + 0.4;

type ShowOptions = {
    blockData: BlockData[] | null | undefined;
    /** Share of the stars to draw. */
    density: number;
    gameStore: GameStateStore;
    getRoot: () => RootState;
    noSound: boolean;
    /** The other garden's palette, once the scene switched to one. */
    readGardenPalette: () => GameBackgroundPaletteKey | null | undefined;
    reducedMotion: boolean;
    showStore: NewYearShowStore;
    snowAccumulation: number | undefined;
    stacks: Stack[] | undefined;
    /** Holds the show at the second it starts from, for a still picture. */
    still: boolean;
};

function resolvePlace({
    blockData,
    gameStore,
    getRoot,
    stacks,
}: Pick<ShowOptions, 'blockData' | 'gameStore' | 'getRoot' | 'stacks'>) {
    const { camera, scene } = getRoot();
    const world = createGardenAvatarCollisionWorld({ blockData, stacks });
    const forward = camera.getWorldDirection(new Vector3());
    const looked = getCameraSnapshots(gameStore).getState()?.target;
    const from = camera.getWorldPosition(new Vector3());
    const reach = forward.y < -0.05 ? -from.y / forward.y : 0;
    const target = looked
        ? { x: looked[0], z: looked[2] }
        : { x: from.x + forward.x * reach, z: from.z + forward.z * reach };
    const avatar = scene.getObjectByName('Interaction:GardenAvatar');
    const { place, yaw } = findNewYearView({
        avoid: avatar ? [avatar.getWorldPosition(new Vector3())] : [],
        columns: resolveGardenFootprintVolumes(
            stacks,
            createGardenFootprintBlockLookup(blockData),
        ).columns,
        preferredYaw: Math.atan2(-forward.x, -forward.z),
        target,
        world,
    });
    return {
        eye: new Vector3(place.x, place.y + newYearEyeHeight, place.z),
        yaw,
    };
}

/**
 * Takes the garden's camera, sky, light and sound over for one show. It
 * gives everything back in `stop`, which also runs in the same moment the
 * show's store goes idle: then no component renders with half of the show
 * gone, such as the avatar starting its own camera.
 */
export function startNewYearShow({
    blockData,
    density,
    gameStore,
    getRoot,
    noSound,
    readGardenPalette,
    reducedMotion,
    showStore,
    snowAccumulation,
    stacks,
    still,
}: ShowOptions) {
    const { camera: overview, scene, size: startSize } = getRoot();
    const { eye, yaw } = resolvePlace({
        blockData,
        gameStore,
        getRoot,
        stacks,
    });
    const clock = getNewYearShowClock(showStore);
    const shells = createFireworkShow();

    const camera = new PerspectiveCamera(60, 1, 0.05, 10_000);
    camera.name = 'NewYear:Camera';
    const view = createNewYearShowCamera({
        camera,
        eye,
        look: showStore.getState().look,
        overview,
        reducedMotion,
        yaw,
    });
    let { height, width } = startSize;
    const readAspect = () => (height > 0 ? width / height : 1);
    view.update(clock.read(), 0, readAspect());

    const fireworks = createNewYearFireworkMeshes({
        calm: reducedMotion,
        density,
        shells,
        spread: getNewYearShowSpread(readAspect()),
    });
    fireworks.group.position.copy(eye);
    fireworks.group.rotation.y = yaw;
    const veil = createNewYearNightVeil();
    veil.mesh.position.copy(eye);
    scene.add(veil.mesh, fireworks.group);

    const endNight = startNewYearNight(gameStore, {
        readGardenPalette,
        snowAccumulation,
    });
    // The sky, the stars and the plants have a form for eyes on the ground.
    gameStore.getState().setGardenAvatarView('first-person');
    getRoot().set({ camera });

    const { appBaseUrl, audio } = gameStore.getState();
    const sound = noSound
        ? null
        : createNewYearShowSound({
              cues: getFireworkSoundCues(shells),
              play: (name, options) => {
                  void audio.playOneShot(
                      'effects',
                      `${appBaseUrl}/assets/sounds/${name}.wav`,
                      options,
                  );
              },
              store: showStore,
          });
    sound?.warm();

    let light: NewYearGardenLight | null = null;
    let stopped = false;
    const unsubscribe = showStore.subscribe(({ stage }) => {
        if (stage === 'idle') stop();
    });

    function stop() {
        if (stopped) return;
        stopped = true;
        unsubscribe();
        clock.pause();
        sound?.stop();
        const root = getRoot();
        resizeWaitingOverview(overview, root.size);
        if (root.camera === camera) root.set({ camera: overview });
        camera.removeFromParent();
        gameStore.getState().setGardenAvatarView('overview');
        endNight();
        light?.restore();
        veil.dispose();
        fireworks.dispose();
    }

    function followScreen() {
        const { size } = getRoot();
        if (size.width === width && size.height === height) return;
        ({ height, width } = size);
        resizeWaitingOverview(overview, size);
        fireworks.setSpread(getNewYearShowSpread(readAspect()));
    }

    function shineOnGarden(
        sky: ReturnType<typeof fireworks.update>,
        delta: number,
    ) {
        if (reducedMotion) return;
        if (!light) {
            const ambient = scene.getObjectByName('Environment:AmbientLight');
            if (!(ambient instanceof AmbientLight)) return;
            light = createNewYearGardenLight(ambient);
        }
        light.update(sky, delta);
    }

    return {
        pause: clock.pause,
        stop,
        update(frameDelta: number) {
            if (stopped) return;
            const delta = Math.min(frameDelta, 0.1);
            const seconds = still
                ? clock.read()
                : clock.tick(performance.now() / 1_000);
            // May end the show, or start it on this very frame.
            showStore.getState().advanceTo(seconds);
            if (stopped) return;
            followScreen();
            view.update(seconds, delta, readAspect());
            veil.setAmount(
                reducedMotion
                    ? 1
                    : MathUtils.smoothstep(
                          seconds,
                          0.3,
                          newYearArrivalFlightSeconds,
                      ),
            );

            const time = seconds - newYearFireworksStartAt;
            if (time < 0) {
                if (seconds >= warmUpAt) fireworks.warm();
                return;
            }
            // A second longer than the show, for the garden's light to settle.
            if (time > fireworkShowSeconds + 1.5) return;
            shineOnGarden(fireworks.update(time, camera.quaternion), delta);
            sound?.update(time);
        },
    };
}

export type NewYearShowRun = ReturnType<typeof startNewYearShow>;
