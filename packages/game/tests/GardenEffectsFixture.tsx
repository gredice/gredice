import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, Mesh, Points } from 'three';
import { groundDecorationAtlasBasePath } from '../src/entities/groundDecorations/groundDecorationConfig';
import { createGroundMulchBatchGeometry } from '../src/entities/raisedBed/groundMulchBatches';
import { MulchPatchMaterial } from '../src/entities/raisedBed/MulchPatch';
import {
    createMulchPatchGeometry,
    getMulchPatchConnectionsFromMask,
} from '../src/entities/raisedBed/mulchPatchGeometry';
import { useBreathSource } from '../src/scene/cold/BreathSources';
import { ColdBreath } from '../src/scene/cold/ColdBreath';
import { LocalizedSteam } from '../src/scene/LocalizedSteam';
import { Perseids } from '../src/scene/PerseidMeteorShower';
import { Scene } from '../src/scene/Scene';
import { Stars } from '../src/scene/Stars';
import { SteamEmitter } from '../src/scene/SteamEmitter';
import { SpriteAtlasBillboard } from '../src/sprites/SpriteAtlasBillboard';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

function Vapour() {
    const head = useMemo(() => new Group(), []);
    // This source is mid-exhale at one second.
    useBreathSource('test:3', head, true);
    return (
        <>
            <SteamEmitter id="cup" position={[-0.16, -0.13, 0]} radius={0.04} />
            <LocalizedSteam
                tier="high"
                enabled
                windSpeed={2}
                windDirection={90}
            />
            <primitive object={head} position={[0.14, 0.045, 0]} />
            <ColdBreath strength={1} tier="high" />
        </>
    );
}

function Mulch() {
    const { tile, batch } = useMemo(() => {
        // Leave the chips off so the inner corner and the straight edge are measurable.
        const tile = createMulchPatchGeometry({
            connections: {
                ...getMulchPatchConnectionsFromMask(0),
                n: true,
                e: true,
            },
            layout: { bedColor: '#bd7937', pieces: [] },
        });
        const batch = createGroundMulchBatchGeometry(
            [{ mask: 0, instances: [{ position: [0.55, 0, 0], rotation: 0 }] }],
            () => tile,
            false,
            [0, 0, 0],
        );
        return { tile, batch };
    }, []);
    useEffect(
        () => () => {
            tile.dispose();
            batch.dispose();
        },
        [tile, batch],
    );
    return (
        <group rotation-x={Math.PI / 2}>
            <mesh geometry={tile} position-x={-0.55}>
                <MulchPatchMaterial />
            </mesh>
            <mesh geometry={batch}>
                <MulchPatchMaterial bakedTileSpace />
            </mesh>
        </group>
    );
}

// Pin the random star positions and a mid-flight trail in both renderers.
// The normal environment scheduler still owns live meteor flights.
function FixedSky() {
    useFrame(
        ({ scene }) => {
            const stars = scene.getObjectByName('Environment:Stars:count:120');
            if (stars instanceof Points || stars instanceof Mesh) {
                const centers = stars.geometry.getAttribute(
                    stars instanceof Points ? 'position' : 'starCenter',
                );
                const colors = stars.geometry.getAttribute(
                    stars instanceof Points ? 'color' : 'starColor',
                );
                const params = stars.geometry.getAttribute('twinkleParams');
                const twinkle = stars.geometry.getAttribute('twinkleColor');
                for (let i = 0; i < centers.count; i++) {
                    colors.setXYZ(i, 0.8, 0.82, 0.88);
                    params.setXYZ(i, 2, i, 0.3);
                    twinkle.setXYZ(i, 1, 1, 1);
                    centers.setXYZ(
                        i,
                        ((i % 15) - 7) * 0.29,
                        (Math.floor(i / 15) - 3.5) * 0.36,
                        -10,
                    );
                }
                for (const attr of [centers, colors, params, twinkle])
                    attr.needsUpdate = true;
            }
            const trail = scene.getObjectByName('Environment:Perseids');
            if (!(trail instanceof Mesh) || !('uniforms' in trail.material))
                return;
            trail.visible = true;
            trail.material.uniforms.uProgress.value = 0.4;
            const positions = trail.geometry.getAttribute('position');
            positions.setXYZ(0, -1.5, 0.74, -42);
            positions.setXYZ(1, -1.5, 0.86, -42);
            positions.setXYZ(2, 1.5, -0.96, -42);
            positions.setXYZ(3, 1.5, -0.64, -42);
            positions.needsUpdate = true;
        },
        { priority: 1 },
    );
    return (
        <>
            <Stars />
            <Perseids visibility={1} meteorsPerHour={0} />
        </>
    );
}

const zooms = { vapour: 800, sky: 100, mulch: 200, sprite: 220, flight: 100 };

export function GardenEffectsFixture({
    effect,
    native,
    occluded = false,
    time = 1,
}: {
    effect: keyof typeof zooms;
    native: boolean;
    occluded?: boolean;
    time?: number;
}) {
    const store = useMemo(
        () =>
            createGameState({ appBaseUrl: '', freezeTime: null, isMock: true }),
        [],
    );
    useDisposeGameStateStore(store);
    return (
        <GameStateContext.Provider value={store}>
            <div style={{ width: 480, height: 320 }}>
                <Scene
                    nativeWebGpu={native}
                    fixedTimeSeconds={time}
                    position={[0, 0, 10]}
                    zoom={zooms[effect]}
                    pixelRatio={effect === 'sky' ? 2 : 1}
                    baseFramesPerSecond={30}
                    rendererOptions={{ antialias: false }}
                >
                    <color attach="background" args={['#212a38']} />
                    <ambientLight intensity={2.5} />
                    {effect === 'vapour' && <Vapour />}
                    {effect === 'sky' && <FixedSky />}
                    {effect === 'flight' && (
                        <Perseids visibility={1} meteorsPerHour={360000} />
                    )}
                    {effect === 'mulch' && <Mulch />}
                    {effect === 'sprite' && (
                        <SpriteAtlasBillboard
                            atlasBasePath={groundDecorationAtlasBasePath}
                            spriteName="flower__yellow"
                            position={[0, -0.5, 0]}
                            windSpeed={16}
                            windDirection={65}
                            debugName="wind"
                        />
                    )}
                    {occluded && (
                        <mesh position-z={-80}>
                            <planeGeometry args={[100, 100]} />
                            <meshBasicMaterial
                                color="#212a38"
                                toneMapped={false}
                            />
                        </mesh>
                    )}
                    <Ready effect={effect} />
                </Scene>
            </div>
        </GameStateContext.Provider>
    );
}

function Ready({ effect }: { effect: keyof typeof zooms }) {
    const frames = useRef(0);
    useFrame(({ scene, renderer }) => {
        if (effect === 'sprite' && !scene.getObjectByName('wind:animatedMesh'))
            return;
        if (
            ++frames.current === 6 &&
            renderer.domElement instanceof HTMLCanvasElement
        )
            renderer.domElement.dataset.effectsReady = 'true';
    });
    return null;
}
