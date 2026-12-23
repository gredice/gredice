import { useEffect, useRef } from 'react';
import {
    type BufferGeometry,
    CircleGeometry,
    DepthTexture,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    OrthographicCamera,
    PlaneGeometry,
    RingGeometry,
    Scene,
    UnsignedIntType,
    WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import {
    actorGroundingShadowGeometry,
    actorGroundingShadowMaterial,
} from '../src/entities/animals/ActorGroundingShadows';
import {
    createStaticContactShadowGeometry,
    createStaticContactShadowMaterial,
    createStaticContactShadowUniforms,
    createVergeTexture,
} from '../src/entities/helpers/StaticContactShadows';
import { packStaticContactShadows } from '../src/entities/helpers/staticContactShadowLayout';
import { contactShadowSurfaceLift } from '../src/scene/contactShadowStyle';
import {
    createStaticOpaqueSceneCacheFinder,
    createStaticOpaqueSceneCacheMarker,
    createStaticOpaqueSceneCacheReplay,
} from '../src/scene/staticOpaqueSceneCacheReplay';

const size = 96;
const samples = 4;

declare global {
    interface Window {
        staticSceneCacheOutline?: {
            drawPond: (options: PondOptions) => ReturnType<typeof drawPond>;
            drawShadow: (
                under: keyof typeof contactShadows,
            ) => ReturnType<typeof drawShadow>;
        };
    }
}

type PondOptions = { bed: boolean; marked: boolean; water: boolean };

function createTarget() {
    const depthTexture = new DepthTexture(size, size, UnsignedIntType);
    const target = new WebGLRenderTarget(size, size, { depthTexture, samples });
    return { depthTexture, target };
}

function createSurface(geometry: BufferGeometry, color: string, z: number) {
    const material = new MeshBasicMaterial({ color, toneMapped: false });
    const surface = new Mesh(geometry, material);
    surface.position.z = z;
    return surface;
}

/** A round green island whose edge catches the light. */
function createIsland() {
    return new Group().add(
        createSurface(new CircleGeometry(0.8, 64), '#00aa00', 1),
        createSurface(new RingGeometry(0.77, 0.8, 64), '#eeffcc', 1.001),
    );
}

/** Drawn before all else, like the garden's own sky. */
function createSky() {
    const sky = createSurface(new PlaneGeometry(2, 2), '#88ccff', -4);
    sky.material.depthWrite = false;
    sky.renderOrder = -1000;
    return sky;
}

/**
 * Draws twice: everything live, and with the still part from the cache. The
 * game makes a cached picture opaque, so its alpha does not count here.
 */
function compareWithCache(
    renderer: WebGLRenderer,
    {
        camera,
        marked,
        moving,
        still,
    }: {
        camera: OrthographicCamera;
        marked: boolean;
        moving: Group;
        still: Group;
    },
) {
    const live = createTarget();
    renderer.setRenderTarget(live.target);
    renderer.render(new Scene().add(still, moving), camera);

    const cache = createTarget();
    const finds = new WebGLRenderTarget(size, size, { depthBuffer: false });
    const textures = {
        colorTexture: cache.target.texture,
        depthTexture: cache.depthTexture,
        samples,
    };
    const marker = createStaticOpaqueSceneCacheMarker(textures);
    const finder = createStaticOpaqueSceneCacheFinder(textures);
    const replay = createStaticOpaqueSceneCacheReplay({
        colorFunction: `
            vec3 replayColor(
                vec3 cachedColor, ivec2 pixel, float cachedDepth, float share
            ) {
                return cachedColor;
            }
        `,
        finderTexture: finds.texture,
        ...textures,
    });
    renderer.setRenderTarget(cache.target);
    renderer.render(new Scene().add(still), camera);
    renderer.autoClear = false;
    if (marked) renderer.render(marker.mesh, camera);
    renderer.setRenderTarget(finds);
    renderer.render(finder.mesh, camera);
    renderer.autoClear = true;
    const cached = createTarget();
    renderer.setRenderTarget(cached.target);
    renderer.render(new Scene().add(replay.scene, moving), camera);

    const expected = new Uint8Array(size * size * 4);
    const actual = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(live.target, 0, 0, size, size, expected);
    renderer.readRenderTargetPixels(cached.target, 0, 0, size, size, actual);
    const colors = new Map<number, number>();
    const differences: number[] = [];
    for (let index = 0; index < actual.length; index += 4) {
        const [red, green, blue] = expected.subarray(index, index + 3);
        const color = (red << 16) | (green << 8) | blue;
        colors.set(color, (colors.get(color) ?? 0) + 1);
        differences.push(
            Math.abs(red - actual[index]),
            Math.abs(green - actual[index + 1]),
            Math.abs(blue - actual[index + 2]),
        );
    }
    replay.dispose();
    finder.dispose();
    marker.dispose();
    finds.dispose();
    for (const { depthTexture, target } of [live, cache, cached]) {
        target.dispose();
        depthTexture.dispose();
    }
    return {
        colors: colors.size,
        largestDifference: Math.max(...differences),
        wrongPixels: differences.filter((value) => value > 8).length,
    };
}

/**
 * An island in a pond. The island and the bed are still, the sky and the
 * water between them are not.
 */
function drawPond(
    renderer: WebGLRenderer,
    { bed, marked, water }: PondOptions,
) {
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 10);
    camera.position.z = 5;
    const still = new Group().add(createIsland());
    if (bed) {
        still.add(createSurface(new PlaneGeometry(2, 2), '#ff0000', -1));
    }
    const moving = new Group().add(createSky());
    if (water) {
        moving.add(createSurface(new PlaneGeometry(2, 2), '#0000ff', 0));
    }
    return compareWithCache(renderer, { camera, marked, moving, still });
}

/** The soft shadow under an animal. */
function createAnimalShadow() {
    const shadow = new InstancedMesh(
        actorGroundingShadowGeometry,
        actorGroundingShadowMaterial,
        1,
    );
    shadow.setMatrixAt(
        0,
        // The height of the matrix is the opacity.
        new Matrix4()
            .makeScale(2, 1, 2)
            .setPosition(0, contactShadowSurfaceLift, 0),
    );
    return shadow;
}

/** The soft shadow under a prop. */
function createPropShadow() {
    const around = { maxX: 2, maxZ: 2, minX: -2, minZ: -2 };
    return new Mesh(
        createStaticContactShadowGeometry(
            packStaticContactShadows([
                {
                    blockId: 'prop',
                    clip: around,
                    foliage: false,
                    halfDepth: 1,
                    halfWidth: 1,
                    key: 'prop',
                    mask: 0,
                    radius: 0.1,
                    rect: around,
                    snow: {
                        coverageMultiplier: 0,
                        crest: 1,
                        lift: 0,
                        maxThickness: 0,
                    },
                    spread: 1,
                    strength: 1,
                    x: 0,
                    y: 0,
                    yaw: 0,
                    z: 0,
                },
            ]),
        ),
        createStaticContactShadowMaterial(
            createStaticContactShadowUniforms(createVergeTexture(null)),
        ),
    );
}

const contactShadows = { animal: createAnimalShadow, prop: createPropShadow };

/**
 * A contact shadow on level ground, from far away. One pixel spans much more
 * depth here than the lift of the shadow.
 */
function drawShadow(
    renderer: WebGLRenderer,
    under: keyof typeof contactShadows,
) {
    const pixelsPerUnit = 10;
    const extent = size / 2 / pixelsPerUnit;
    const camera = new OrthographicCamera(
        -extent,
        extent,
        extent,
        -extent,
        0.1,
        400,
    );
    camera.position.set(-100, 100, -100);
    camera.lookAt(0, 0, 0);
    const ground = createSurface(new PlaneGeometry(40, 40), '#77bb44', 0);
    ground.rotateX(-Math.PI / 2);
    // Just above the shadow, which must still draw in front: not every
    // renderer lets a sample of level ground hide it.
    ground.position.y = contactShadowSurfaceLift + 0.002;
    const shadow = contactShadows[under]();
    shadow.frustumCulled = false;
    return compareWithCache(renderer, {
        camera,
        marked: true,
        moving: new Group().add(shadow),
        still: new Group().add(ground),
    });
}

export function StaticSceneCacheOutlineFixture() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!canvasRef.current) return;
        const renderer = new WebGLRenderer({ canvas: canvasRef.current });
        // A capture starts from empty samples.
        renderer.setClearAlpha(0);
        window.staticSceneCacheOutline = {
            drawPond: (options) => drawPond(renderer, options),
            drawShadow: (under) => drawShadow(renderer, under),
        };
        return () => {
            window.staticSceneCacheOutline = undefined;
            renderer.dispose();
        };
    }, []);

    return <canvas height={size} ref={canvasRef} width={size} />;
}
