import { Canvas, useFrame } from '@react-three/fiber/legacy';
import { useRef } from 'react';
import type { MeshStandardMaterial } from 'three';
import {
    HoverOutline,
    HoverOutlineEffect,
    HoverOutlineProvider,
} from '../src/entities/helpers/HoverOutline';
import { SceneTimeProvider } from '../src/scene/SceneTime';

function readLightsVersion(properties: unknown) {
    return typeof properties === 'object' &&
        properties !== null &&
        'lightsStateVersion' in properties
        ? properties.lightsStateVersion
        : undefined;
}

/**
 * Counts on the canvas how often the box's lit program is looked up, and how
 * many programs the renderer holds.
 */
function LitTarget() {
    const material = useRef<MeshStandardMaterial>(null);
    const lightsVersion = useRef<unknown>(undefined);
    const lookups = useRef(0);

    useFrame(({ gl }) => {
        const version = readLightsVersion(gl.properties.get(material.current));
        if (version !== lightsVersion.current) {
            lightsVersion.current = version;
            lookups.current += 1;
        }
        gl.domElement.dataset.programLookups = String(lookups.current);
        gl.domElement.dataset.programs = String(gl.info.programs?.length);
    });

    return (
        <mesh position={[-1, 0, 0]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial ref={material} color="#3f6585" />
        </mesh>
    );
}

/** A lit outlined box on the left, and one under a hidden parent on the right. */
export function HoverOutlineLitFixture({ hovered = true }) {
    return (
        <div style={{ height: 240, width: 360 }}>
            <Canvas
                orthographic
                camera={{ position: [0, 0, 10], zoom: 80 }}
                dpr={1}
                frameloop="always"
                gl={{ antialias: false, preserveDrawingBuffer: true }}
            >
                <color attach="background" args={['#171b24']} />
                <ambientLight />
                <directionalLight position={[1, 2, 3]} />
                <SceneTimeProvider
                    baseFramesPerSecond={60}
                    suspendWhenOffscreen={false}
                >
                    <HoverOutlineProvider>
                        <HoverOutline hovered={hovered} pop={false}>
                            <LitTarget />
                        </HoverOutline>
                        <group visible={false}>
                            <HoverOutline hovered={hovered} pop={false}>
                                <mesh position={[1, 0, 0]}>
                                    <boxGeometry args={[1, 1, 1]} />
                                </mesh>
                            </HoverOutline>
                        </group>
                        <HoverOutlineEffect />
                    </HoverOutlineProvider>
                </SceneTimeProvider>
            </Canvas>
        </div>
    );
}
