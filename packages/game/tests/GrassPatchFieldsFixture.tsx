import { useThree } from '@react-three/fiber/legacy';
import { useEffect, useMemo, useState } from 'react';
import { type IUniform, MeshStandardMaterial, type WebGLRenderer } from 'three';
import { bindGrassPatchFields } from '../src/entities/helpers/grassPatchFields';
import { applyGroundPatchMaterial } from '../src/entities/helpers/groundPatchMaterial';
import { createTerrainEdgeMaterial } from '../src/entities/terrainRim/terrainEdgeMaterial';
import { Scene } from '../src/scene/Scene';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

declare global {
    interface Window {
        grassPatchFields?: {
            compare: () => ReturnType<typeof compareWithPattern>;
            ready: () => boolean;
        };
    }
}

function readPixels(gl: WebGLRenderer, draw: () => void) {
    draw();
    const context = gl.getContext();
    const { drawingBufferHeight: height, drawingBufferWidth: width } = context;
    const pixels = new Uint8Array(width * height * 4);
    context.readPixels(
        0,
        0,
        width,
        height,
        context.RGBA,
        context.UNSIGNED_BYTE,
        pixels,
    );
    return pixels;
}

/**
 * Draws one frame with the texture, one with an empty texture and one with the
 * pattern worked out.
 */
function compareWithPattern(gl: WebGLRenderer, draw: () => void) {
    const uniforms: Record<string, IUniform> = {};
    bindGrassPatchFields(uniforms, gl, false);
    const { uGrassPatchFields: fields, uGrassPatchFieldsReady: ready } =
        uniforms;
    const drawn = readPixels(gl, draw);
    const texture = fields.value;
    fields.value = null;
    const empty = readPixels(gl, draw);
    fields.value = texture;
    ready.value = 0;
    const worked = readPixels(gl, draw);
    ready.value = 1;

    const width = gl.getContext().drawingBufferWidth;
    let edgeReadsTexture = false;
    let topReadsTexture = false;
    let largest = 0;
    let visible = 0;
    let darkest = 255;
    let lightest = 0;
    // Green, where the patches show most.
    for (let index = 1; index < drawn.length; index += 4) {
        const difference = Math.abs(drawn[index] - worked[index]);
        largest = Math.max(largest, difference);
        if (difference > 2) visible += 1;
        darkest = Math.min(darkest, worked[index]);
        lightest = Math.max(lightest, worked[index]);
        if (drawn[index] === empty[index]) continue;
        if (((index - 1) / 4) % width < width / 2) topReadsTexture = true;
        else edgeReadsTexture = true;
    }
    return {
        contrast: lightest - darkest,
        edgeReadsTexture,
        largest,
        topReadsTexture,
        visibleShare: (visible * 4) / drawn.length,
    };
}

function GrassPatchFieldsProbe({ x, z }: { x: number; z: number }) {
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);

    useEffect(() => {
        camera.position.set(x, 50, z);
        camera.rotation.set(-Math.PI / 2, 0, 0);
        const uniforms: Record<string, IUniform> = {};
        bindGrassPatchFields(uniforms, gl, false);
        window.grassPatchFields = {
            compare: () =>
                compareWithPattern(gl, () => gl.render(scene, camera)),
            ready: () => uniforms.uGrassPatchFieldsReady.value === 1,
        };
        return () => {
            window.grassPatchFields = undefined;
        };
    }, [camera, gl, scene, x, z]);

    return null;
}

/**
 * A lawn seen from straight above. The left half of the view stands for block
 * tops and the right half for terrain edges, which read the pattern at their
 * vertices.
 */
export function GrassPatchFieldsFixture({
    x = 0,
    z = 0,
    zoom,
}: {
    x?: number;
    z?: number;
    zoom: number;
}) {
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '/',
                freezeTime: null,
                isMock: true,
            }),
        [],
    );
    useDisposeGameStateStore(store);
    const [materials] = useState(() => {
        const lawn = new MeshStandardMaterial({ color: '#2f5a17' });
        return {
            edge: createTerrainEdgeMaterial(lawn, 'grass'),
            top: applyGroundPatchMaterial(lawn.clone(), 'grass', {}),
        };
    });

    return (
        <GameStateContext.Provider value={store}>
            <div style={{ height: 480, width: 640 }}>
                <Scene
                    baseFramesPerSecond={30}
                    pixelRatio={1}
                    position={[x, 50, z]}
                    rendererOptions={{ preserveDrawingBuffer: true }}
                    zoom={zoom}
                >
                    {/* As bright as a sunlit lawn in the game. */}
                    <ambientLight intensity={10} />
                    <mesh
                        material={materials.top}
                        position={[x - 20, 0.4, z]}
                        rotation={[-Math.PI / 2, 0, 0]}
                    >
                        <planeGeometry args={[40, 80]} />
                    </mesh>
                    <mesh
                        material={materials.edge}
                        // Off the floor: the patches do not depend on height.
                        position={[x + 20, 1.2, z]}
                        rotation={[-Math.PI / 2, 0, 0]}
                    >
                        <planeGeometry args={[40, 80, 160, 320]} />
                    </mesh>
                    <GrassPatchFieldsProbe x={x} z={z} />
                </Scene>
            </div>
        </GameStateContext.Provider>
    );
}
