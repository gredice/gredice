import { resolveAvatarSource } from '@gredice/ui/Avatar';
import { useFrame, useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import type { GameAssetName } from '../src/data/models';
import { useActorGroundingShadow } from '../src/entities/animals/ActorGroundingShadows';
import {
    animateGardenAvatarRig,
    avatarModelScale,
    prepareGardenAvatarModel,
} from '../src/entities/avatar/GardenAvatar';
import {
    type GardenAvatarKind,
    getGardenAvatarConfig,
} from '../src/entities/avatar/gardenAvatarAssets';
import { EntityFactory } from '../src/entities/EntityFactory';
import { EntityInstances } from '../src/entities/EntityInstances';
import { createMockGarden } from '../src/hooks/useCurrentGarden';
import { getLocalSandboxBlockData } from '../src/localSandboxBlockData';
import { Environment } from '../src/scene/Environment';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';

/** Art captures of a garden avatar in the game renderer. */
export type GardenAvatarShot =
    | 'turnaround'
    | 'action'
    | 'closeup'
    | 'garden'
    | 'review';

type AvatarPose = {
    crouchAmount?: number;
    grounded?: boolean;
    lift?: number;
    seated?: boolean;
    /** -1 or 1: the stride extreme with that leg forward. */
    stride?: number;
};

type AvatarFigure = {
    id: string;
    pose?: AvatarPose;
    /** Along the screen's horizontal axis, in tiles. */
    right?: number;
    /** Toward the camera, in tiles. */
    near?: number;
    /** Turn away from facing the camera, in radians. */
    turn: number;
};

const groundY = 0.4;
// The game camera looks from (-1, 1, -1): this yaw faces it.
const facingCamera = Math.PI / 4;
const screenRight = new Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2);
const towardCamera = new Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2);
// One stride is 0.82 (audio/leafStepState.ts); a quarter in is its extreme.
const strideExtreme = 0.82 / 4;

type AvatarShot = {
    figures: AvatarFigure[];
    height: number;
    target: [number, number, number];
    width: number;
    zoom: number;
};

const shots: Record<GardenAvatarShot, AvatarShot> = {
    turnaround: {
        figures: [
            { id: 'front', right: -2.3, turn: 0 },
            { id: 'three-quarter', right: -1.15, turn: -0.66 },
            { id: 'side', right: 0, turn: -Math.PI / 2 },
            { id: 'back-three-quarter', right: 1.15, turn: -2.45 },
            { id: 'back', right: 2.3, turn: Math.PI },
        ],
        height: 430,
        target: [0, groundY + 0.82, 0],
        width: 1180,
        zoom: 190,
    },
    action: {
        figures: [
            { id: 'walk-a', right: -2.3, turn: -0.66, pose: { stride: 1 } },
            { id: 'walk-b', right: -1.15, turn: 2.5, pose: { stride: -1 } },
            { id: 'seated', right: 0, turn: -0.5, pose: { seated: true } },
            {
                id: 'jump',
                right: 1.15,
                turn: 0.5,
                pose: { grounded: false, lift: 0.34 },
            },
            {
                id: 'crouch',
                right: 2.3,
                turn: -0.3,
                pose: { crouchAmount: 1 },
            },
        ],
        height: 460,
        target: [0, groundY + 0.86, 0],
        width: 1180,
        zoom: 190,
    },
    closeup: {
        figures: [{ id: 'portrait', turn: -0.42 }],
        height: 620,
        target: [0, groundY + 1.02, 0],
        width: 560,
        zoom: 400,
    },
    // One avatar next to its profile portrait: front, three-quarter, side,
    // back and mid-stride.
    review: {
        figures: [
            { id: 'front', right: -2, turn: 0 },
            { id: 'three-quarter', right: -1, turn: -0.66 },
            { id: 'side', right: 0, turn: -Math.PI / 2 },
            { id: 'back', right: 1, turn: Math.PI },
            { id: 'walk', right: 2, turn: -0.66, pose: { stride: 1 } },
        ],
        height: 400,
        target: [0, groundY + 0.82, 0],
        width: 860,
        zoom: 165,
    },
    garden: {
        figures: [
            { id: 'standing', right: -0.75, near: 0.9, turn: -0.5 },
            {
                id: 'walking',
                right: 1.3,
                near: 0.2,
                turn: 2.2,
                pose: { stride: 1 },
            },
        ],
        height: 520,
        target: [0, groundY + 0.5, 0],
        width: 760,
        zoom: 100,
    },
};

// The other kinds keep a shot readable: the small ones (a ladybug, a frog)
// are drawn larger, and wide ones (a butterfly's wings) stand further
// apart. The canvas widens to keep the row in frame. The garden shot keeps
// the world's scale.
const kindFraming: Record<GardenAvatarKind, { zoom: number; spacing: number }> =
    {
        figure: { zoom: 1, spacing: 1 },
        flyer: { zoom: 1, spacing: 1.45 },
        crawler: { zoom: 1.6, spacing: 1 },
        hopper: { zoom: 1.5, spacing: 1.1 },
    };

function framedShot(shot: GardenAvatarShot, asset: GameAssetName): AvatarShot {
    const view = shots[shot];
    const { zoom, spacing } = kindFraming[getGardenAvatarConfig(asset).kind];
    if (shot === 'garden' || (zoom === 1 && spacing === 1)) {
        return view;
    }
    return {
        ...view,
        figures: view.figures.map((figure) => ({
            ...figure,
            near: (figure.near ?? 0) * spacing,
            right: (figure.right ?? 0) * spacing,
        })),
        target: [
            view.target[0],
            groundY + (view.target[1] - groundY) / zoom,
            view.target[2],
        ],
        width: Math.round(view.width * zoom * spacing),
        zoom: view.zoom * zoom,
    };
}

function PosedAvatar({
    asset,
    figure,
}: {
    asset: GameAssetName;
    figure: AvatarFigure;
}) {
    const gltf = useGameGLTF(asset);
    const model = useMemo(() => {
        const scene = gltf.scene.clone(true);
        return { ...prepareGardenAvatarModel(scene, asset), scene };
    }, [asset, gltf.scene]);
    const position = useMemo(
        () =>
            new Vector3(0, groundY + (figure.pose?.lift ?? 0), 0)
                .addScaledVector(screenRight, figure.right ?? 0)
                .addScaledVector(towardCamera, figure.near ?? 0),
        [figure],
    );
    const yaw = facingCamera + figure.turn;
    const updateShadow = useActorGroundingShadow({
        id: `garden-avatar-${figure.id}`,
        primaryCasterCount: 0,
        species: 'avatar',
    });

    useLayoutEffect(() => {
        const pose = figure.pose ?? {};
        // One long step lands the damped rig on the pose.
        animateGardenAvatarRig({
            crouchAmount: pose.crouchAmount ?? 0,
            delta: 10,
            distanceWalked:
                pose.stride === undefined
                    ? 0
                    : pose.stride > 0
                      ? strideExtreme
                      : strideExtreme * 3,
            elapsed: 0,
            grounded: pose.grounded ?? true,
            headPitch: 0,
            rig: model.rig,
            seated: pose.seated ?? false,
            walkAmount: pose.stride === undefined ? 0 : 1,
        });
    }, [figure, model.rig]);

    useFrame(() => {
        updateShadow?.({
            actorY: position.y,
            receiverY: groundY,
            visible: true,
            x: position.x,
            yaw,
            z: position.z,
        });
    });

    return (
        <group position={position} rotation-y={yaw}>
            <group scale={avatarModelScale}>
                <primitive object={model.scene} />
            </group>
        </group>
    );
}

function ReadyProbe({
    onReady,
    target,
}: {
    onReady: () => void;
    target: [number, number, number];
}) {
    const { camera } = useThree();
    const frames = useRef(0);
    const reported = useRef(false);
    useSceneTimeInvalidation('test:garden-avatar-ready', !reported.current);
    useLayoutEffect(() => {
        camera.position.set(target[0] - 100, target[1] + 100, target[2] - 100);
        camera.lookAt(...target);
        camera.updateProjectionMatrix();
    }, [camera, target]);
    useFrame(() => {
        if (++frames.current < 40 || reported.current) return;
        reported.current = true;
        onReady();
    });
    return null;
}

export function GardenAvatarFixture({
    asset = 'FarmerAvatar',
    avatarUrl,
    night = false,
    shot,
}: {
    asset?: GameAssetName;
    /** A profile avatar's stored URL: its portrait shows left of the scene. */
    avatarUrl?: string;
    night?: boolean;
    shot: GardenAvatarShot;
}) {
    const portrait = avatarUrl ? resolveAvatarSource(avatarUrl) : undefined;
    const [ready, setReady] = useState(false);
    const [portraitLoaded, setPortraitLoaded] = useState(false);
    const view = useMemo(() => framedShot(shot, asset), [asset, shot]);
    const stacks = useMemo(() => {
        const props: Record<string, { name: string; rotation: number }> =
            shot === 'garden'
                ? {
                      '0,1': { name: 'Raised_Bed', rotation: 0 },
                      '1,1': { name: 'Raised_Bed', rotation: 0 },
                      '2,-2': { name: 'Tree', rotation: 0 },
                      '-3,0': { name: 'Bush', rotation: 0 },
                      '2,1': { name: 'Bucket', rotation: 1 },
                      '-2,2': { name: 'WoodenBench', rotation: 1 },
                  }
                : {};
        return Array.from({ length: 121 }, (_, index) => {
            const x = (index % 11) - 5;
            const z = Math.floor(index / 11) - 5;
            const prop = props[`${x},${z}`];
            return {
                position: new Vector3(x, 0, z),
                blocks: [
                    { name: 'Block_Grass', id: `ground:${index}`, rotation: 0 },
                    ...(prop ? [{ ...prop, id: `prop:${index}` }] : []),
                ],
            };
        });
    }, [shot]);
    const client = useMemo(() => {
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false, staleTime: Infinity } },
        });
        queryClient.setQueryData(
            ['blocks', 'local'],
            getLocalSandboxBlockData(),
        );
        queryClient.setQueryData(['gardens', 'current', 'summer', 'default'], {
            ...createMockGarden('summer', 'default'),
            stacks,
            raisedBeds: [],
        });
        queryClient.setQueryData(['sorts'], []);
        queryClient.setQueryData(['operations'], []);
        queryClient.setQueryData(['currentUser'], null);
        return queryClient;
    }, [stacks]);
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '',
                isMock: true,
                authenticatedGardenQueriesEnabled: false,
                winterMode: 'summer',
                freezeTime: new Date(
                    night
                        ? '2026-08-11T22:30:00+02:00'
                        : '2026-08-11T12:00:00+02:00',
                ),
                dayNightCycleDisabled: false,
            }),
        [night],
    );
    useDisposeGameStateStore(store);
    const quality = gameQualityProfiles.high;
    const weather = {
        cloudy: 0,
        foggy: 0,
        rainy: 0,
        snowy: 0,
        snowAccumulation: 0,
        windSpeed: 0,
        windDirection: 0,
    };

    return (
        <NuqsAdapter>
            <QueryClientProvider client={client}>
                <GameStateContext.Provider value={store}>
                    <div
                        data-ready={
                            ready && (!portrait || portraitLoaded)
                                ? 'true'
                                : 'false'
                        }
                        data-testid="garden-avatar"
                        style={{ display: 'flex', width: 'fit-content' }}
                    >
                        {portrait ? (
                            // biome-ignore lint/performance/noImgElement: a component-test fixture, rendered outside Next.js
                            <img
                                alt="Profile portrait"
                                height={view.height}
                                onLoad={() => setPortraitLoaded(true)}
                                src={portrait}
                                style={{
                                    background: '#dfe8f5',
                                    objectFit: 'contain',
                                    padding: 24,
                                }}
                                width={view.height}
                            />
                        ) : null}
                        <div
                            style={{
                                height: view.height,
                                position: 'relative',
                                width: view.width,
                            }}
                        >
                            <Scene
                                animateSprings={false}
                                fixedTimeSeconds={12}
                                frameloop="always"
                                pixelRatio={1}
                                position={[-100, 100, -100]}
                                quality={quality}
                                style={{ height: '100%', width: '100%' }}
                                zoom={view.zoom}
                            >
                                <Environment
                                    noSound
                                    quality={quality}
                                    weather={weather}
                                />
                                <Suspense fallback={null}>
                                    <EntityInstances
                                        quality={quality}
                                        stacks={stacks}
                                        weather={weather}
                                    />
                                    {stacks.flatMap((stack) =>
                                        stack.blocks
                                            .slice(1)
                                            .map((block) => (
                                                <EntityFactory
                                                    block={block}
                                                    key={block.id}
                                                    name={block.name}
                                                    noControl
                                                    rotation={block.rotation}
                                                    stack={stack}
                                                />
                                            )),
                                    )}
                                    {view.figures.map((figure) => (
                                        <PosedAvatar
                                            asset={asset}
                                            figure={figure}
                                            key={figure.id}
                                        />
                                    ))}
                                    <ReadyProbe
                                        onReady={() => setReady(true)}
                                        target={view.target}
                                    />
                                </Suspense>
                            </Scene>
                        </div>
                    </div>
                </GameStateContext.Provider>
            </QueryClientProvider>
        </NuqsAdapter>
    );
}
