import { useThree } from '@react-three/fiber';
import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    Box3,
    BufferGeometry,
    type Camera,
    Color,
    DoubleSide,
    type Group,
    type Material,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    NearestFilter,
    NoBlending,
    type Object3D,
    OrthographicCamera,
    PerspectiveCamera,
    PlaneGeometry,
    RedFormat,
    Scene,
    ShaderMaterial,
    type Texture,
    UnsignedByteType,
    Vector2,
    Vector3,
    WebGLRenderTarget,
} from 'three';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import { usePrefersReducedMotion } from '../../scene/IdleBreathingMotion';
import { readMaterialsOnceLinked } from '../../scene/rendererPrograms';
import { useSceneFrame } from '../../scene/SceneFrameProvider';
import { useSceneRenderRequest, useSceneResume } from '../../scene/SceneTime';
import {
    isWebGpuRenderer,
    type SceneRenderer,
} from '../../scene/sceneRenderer';
import { useSpring } from '../../scene/sceneSpring';
import { useSceneAfterFrame } from '../../scene/useSceneAfterFrame';
import { useSettledGardenEffect } from '../../scene/useSettledGardenEffect';
import { nativeGarden } from '../../scene/webgpu/nativeGarden';
import {
    type BouncePivot,
    hoverPopConfig,
    hoverPopScale,
    popTransform,
} from './bounceMotion';
import {
    maxOutlineThickness,
    unreachableSquaredDistance,
} from './hoverOutlineDistance';
import {
    captureHoverOutlineMaskCacheSnapshot,
    type HoverOutlineMaskCacheSnapshot,
    hoverOutlineMaskCacheSnapshotMatches,
    isEffectivelyVisible,
} from './hoverOutlineMaskCache';
import {
    type HoverOutlineNormalizedBounds,
    type HoverOutlineRegion,
    resolveHoverOutlineRegion,
} from './hoverOutlineRegion';

type HoverOutlineTarget = {
    active: boolean;
    color: string;
    contentKey: unknown;
    instanceId?: string;
    object: Object3D;
    opacity: number;
    priority: number;
    thickness: number;
};

type PreparedHoverOutlineGroup = {
    firstTarget: HoverOutlineTarget;
    region: HoverOutlineRegion;
    targets: HoverOutlineTarget[];
};

type HoverOutlineMaskCacheEntry = {
    group: PreparedHoverOutlineGroup;
    snapshot: HoverOutlineMaskCacheSnapshot;
};

type HoverOutlineRegistry = {
    deleteTarget: (id: symbol) => void;
    getActiveTargets: () => HoverOutlineTarget[];
    getSnapshot: () => number;
    registerAnimatedPart: (instanceId: string, part: Object3D) => () => void;
    resolveAnimatedTargets: (
        group: HoverOutlineTarget[],
    ) => HoverOutlineTarget[];
    setTarget: (id: symbol, target: HoverOutlineTarget) => void;
    subscribe: (listener: () => void) => () => void;
};

const HoverOutlineContext = createContext<HoverOutlineRegistry | null>(null);
const noopSubscribe = () => () => {};
const zeroSnapshot = () => 0;

function createMaskMaterial() {
    const material = new MeshBasicMaterial({
        blending: NoBlending,
        color: 'white',
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
    });
    material.fog = false;
    return material;
}

/**
 * The mask is drawn from a scene of its own. Three keeps the lights per scene:
 * a pass over the garden's scene that draws only the outlined objects sees no
 * lights, so every lit material resolves its program again in the garden's next
 * frame. The matrices are the ones the garden was just drawn with.
 */
function createMaskScene() {
    const scene = new Scene();
    scene.matrixWorldAutoUpdate = false;
    scene.overrideMaterial = createMaskMaterial();
    return scene;
}

function createHorizontalDistanceMaterial() {
    return new ShaderMaterial({
        uniforms: {
            maskTexture: { value: null as Texture | null },
            cropSize: { value: new Vector2(1, 1) },
            radius: { value: 1 },
        },
        vertexShader: `
            void main() {
                gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D maskTexture;
            uniform vec2 cropSize;
            uniform float radius;

            void main() {
                ivec2 activeSize = ivec2(cropSize);
                ivec2 pixel = ivec2(gl_FragCoord.xy);
                float nearestDistanceSquared = ${unreachableSquaredDistance.toFixed(
                    1,
                )};

                for (int x = -${maxOutlineThickness}; x <= ${maxOutlineThickness}; x++) {
                    if (abs(float(x)) > radius) {
                        continue;
                    }

                    ivec2 candidate = pixel + ivec2(x, 0);
                    if (
                        candidate.x >= 0 &&
                        candidate.x < activeSize.x &&
                        candidate.y >= 0 &&
                        candidate.y < activeSize.y &&
                        texelFetch(maskTexture, candidate, 0).r > 0.5
                    ) {
                        nearestDistanceSquared = min(
                            nearestDistanceSquared,
                            float(x * x)
                        );
                    }
                }

                gl_FragColor = vec4(
                    nearestDistanceSquared / ${unreachableSquaredDistance.toFixed(
                        1,
                    )},
                    0.0,
                    0.0,
                    1.0
                );
            }
        `,
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
    });
}

function createOutlineMaterial() {
    return new ShaderMaterial({
        uniforms: {
            cropMin: { value: new Vector2(0, 0) },
            cropSize: { value: new Vector2(1, 1) },
            horizontalDistanceTexture: { value: null as Texture | null },
            maskTexture: { value: null as Texture | null },
            outlineColor: { value: new Color('white') },
            opacity: { value: 1 },
            radius: { value: 1 },
            screenMax: { value: new Vector2(1, 1) },
            screenMin: { value: new Vector2(0, 0) },
            thickness: { value: 5 },
        },
        vertexShader: `
            uniform vec2 screenMax;
            uniform vec2 screenMin;

            void main() {
                vec2 clipMin = screenMin * 2.0 - 1.0;
                vec2 clipMax = screenMax * 2.0 - 1.0;

                gl_Position = vec4(mix(clipMin, clipMax, uv), 0.0, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec2 cropMin;
            uniform vec2 cropSize;
            uniform sampler2D horizontalDistanceTexture;
            uniform sampler2D maskTexture;
            uniform vec3 outlineColor;
            uniform float opacity;
            uniform float radius;
            uniform float thickness;

            void main() {
                ivec2 activeSize = ivec2(cropSize);
                ivec2 pixel = ivec2(gl_FragCoord.xy) - ivec2(cropMin);
                float center = texelFetch(maskTexture, pixel, 0).r;
                float nearestDistanceSquared = ${unreachableSquaredDistance.toFixed(
                    1,
                )};

                for (int y = -${maxOutlineThickness}; y <= ${maxOutlineThickness}; y++) {
                    if (abs(float(y)) > radius) {
                        continue;
                    }

                    ivec2 candidate = pixel + ivec2(0, y);
                    if (
                        candidate.x >= 0 &&
                        candidate.x < activeSize.x &&
                        candidate.y >= 0 &&
                        candidate.y < activeSize.y
                    ) {
                        float horizontalDistanceSquared = floor(
                            texelFetch(
                                horizontalDistanceTexture,
                                candidate,
                                0
                            ).r * ${unreachableSquaredDistance.toFixed(1)} + 0.5
                        );
                        nearestDistanceSquared = min(
                            nearestDistanceSquared,
                            horizontalDistanceSquared + float(y * y)
                        );
                    }
                }

                float expanded =
                    nearestDistanceSquared <= thickness * thickness ? 1.0 : 0.0;
                float alpha = expanded * (1.0 - center) * opacity;
                if (alpha < 0.01) {
                    discard;
                }

                gl_FragColor = vec4(outlineColor, alpha);
            }
        `,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        transparent: true,
    });
}

type ScreenBoundsScratch = {
    box: Box3;
    point: Vector3;
};

type ObjectWithMaterial = Object3D & {
    material: Material | Material[] | null | undefined;
};

function hasMaterial(object: Object3D): object is ObjectWithMaterial {
    return 'material' in object;
}

function getObjectMaterials(object: Object3D) {
    if (!hasMaterial(object)) {
        return [];
    }

    if (!object.material) {
        return [];
    }

    return Array.isArray(object.material) ? object.material : [object.material];
}

function getOutlineNormalizedBounds({
    camera,
    scratch,
    targets,
}: {
    camera: Camera;
    scratch: ScreenBoundsScratch;
    targets: HoverOutlineTarget[];
}): HoverOutlineNormalizedBounds | null {
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;

    for (const target of targets) {
        scratch.box.setFromObject(target.object);

        if (scratch.box.isEmpty()) {
            continue;
        }

        const { max, min } = scratch.box;

        for (let xIndex = 0; xIndex < 2; xIndex++) {
            for (let yIndex = 0; yIndex < 2; yIndex++) {
                for (let zIndex = 0; zIndex < 2; zIndex++) {
                    scratch.point
                        .set(
                            xIndex === 0 ? min.x : max.x,
                            yIndex === 0 ? min.y : max.y,
                            zIndex === 0 ? min.z : max.z,
                        )
                        .project(camera);

                    if (
                        !Number.isFinite(scratch.point.x) ||
                        !Number.isFinite(scratch.point.y)
                    ) {
                        continue;
                    }

                    const x = scratch.point.x * 0.5 + 0.5;
                    const y = scratch.point.y * 0.5 + 0.5;

                    maxX = Math.max(maxX, x);
                    maxY = Math.max(maxY, y);
                    minX = Math.min(minX, x);
                    minY = Math.min(minY, y);
                }
            }
        }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
        return null;
    }

    const bounds = {
        maxX,
        maxY,
        minX,
        minY,
    };

    if (bounds.minX >= bounds.maxX || bounds.minY >= bounds.maxY) {
        return null;
    }

    return bounds;
}

function useHoverOutlineRegistry() {
    const listeners = useRef(new Set<() => void>());
    const targets = useRef(new Map<symbol, HoverOutlineTarget>());
    const version = useRef(0);

    return useMemo<HoverOutlineRegistry>(() => {
        const animatedParts = new Map<string, Set<Object3D>>();
        const notify = () => {
            version.current += 1;
            for (const listener of listeners.current) {
                listener();
            }
        };

        return {
            deleteTarget: (id) => {
                if (!targets.current.delete(id)) {
                    return;
                }
                notify();
            },
            getActiveTargets: () =>
                Array.from(targets.current.values()).filter(
                    (target) => target.active && target.object.parent,
                ),
            getSnapshot: () => version.current,
            registerAnimatedPart: (instanceId, part) => {
                const parts =
                    animatedParts.get(instanceId) ?? new Set<Object3D>();
                parts.add(part);
                animatedParts.set(instanceId, parts);
                return () => {
                    parts.delete(part);
                    if (!parts.size) animatedParts.delete(instanceId);
                };
            },
            resolveAnimatedTargets: (group) => {
                if (!animatedParts.size) return group;

                // A hover proxy can cover several parts, while pickup has a
                // proxy per part. Draw the moving meshes once per style.
                const resolved: HoverOutlineTarget[] = [];
                const seen = new Set<string>();
                for (const target of group) {
                    const { instanceId } = target;
                    const parts = instanceId && animatedParts.get(instanceId);
                    if (!instanceId || !parts) {
                        resolved.push(target);
                    } else if (!seen.has(instanceId)) {
                        seen.add(instanceId);
                        for (const object of parts) {
                            resolved.push({
                                ...target,
                                object,
                                contentKey: undefined,
                            });
                        }
                    }
                }
                return resolved;
            },
            setTarget: (id, target) => {
                targets.current.set(id, target);
                notify();
            },
            subscribe: (listener) => {
                listeners.current.add(listener);
                return () => listeners.current.delete(listener);
            },
        };
    }, []);
}

/**
 * Register the base meshes while they animate outside the batch. The mask
 * follows their current pose even when hover starts partway through a hop.
 */
export function useRegisterAnimatedOutlinePart() {
    return useContext(HoverOutlineContext)?.registerAnimatedPart;
}

function useTargetId() {
    const id = useRef<symbol>(Symbol('hover-outline-target'));
    return id.current;
}

/** Proxies carry invisible materials, which Three would leave out of the mask. */
function showHiddenMaterials(objects: Object3D[]) {
    const hiddenMaterials: Material[] = [];

    for (const object of objects) {
        object.traverse((child) => {
            for (const material of getObjectMaterials(child)) {
                if (!material.visible) {
                    hiddenMaterials.push(material);
                    material.visible = true;
                }
            }
        });
    }

    return () => {
        for (const material of hiddenMaterials) {
            material.visible = false;
        }
    };
}

function saveRenderTarget(renderer: SceneRenderer) {
    if (isWebGpuRenderer(renderer)) {
        const target = renderer.getRenderTarget();
        return () => renderer.setRenderTarget(target);
    }
    const target = renderer.getRenderTarget();
    return () => renderer.setRenderTarget(target);
}

function renderMask({
    camera,
    gl,
    maskScene,
    region,
    renderTarget,
    scene,
    targets,
}: {
    camera: Camera;
    gl: SceneRenderer;
    maskScene: Scene;
    region: HoverOutlineRegion;
    renderTarget: WebGLRenderTarget;
    scene: Scene;
    targets: HoverOutlineTarget[];
}) {
    const objects = targets
        .map((target) => target.object)
        .filter((object) => isEffectivelyVisible(object, scene));
    const hideMaterials = showHiddenMaterials(objects);
    const previousCameraLayers = camera.layers.mask;
    const restoreRenderTarget = saveRenderTarget(gl);
    const previousClearAlpha = gl.getClearAlpha();
    const previousAutoClear = gl.autoClear;
    const previousClearColor = gl.getClearColor(new Color());
    const native = isWebGpuRenderer(gl);
    const cropCamera =
        native &&
        (camera instanceof OrthographicCamera ||
            camera instanceof PerspectiveCamera)
            ? camera
            : null;
    const previousView = cropCamera?.view ? { ...cropCamera.view } : null;
    const previousAspect =
        cropCamera instanceof PerspectiveCamera ? cropCamera.aspect : undefined;

    try {
        camera.layers.enableAll();
        // Listed for this render only. `add` would take the objects out of the
        // garden's scene.
        maskScene.children = objects;
        gl.autoClear = false;
        if (cropCamera) {
            cropCamera.setViewOffset(
                region.drawingBuffer.width,
                region.drawingBuffer.height,
                region.crop.x,
                region.drawingBuffer.height - region.crop.maxY,
                region.crop.width,
                region.crop.height,
            );
            renderTarget.viewport.set(
                0,
                0,
                region.crop.width,
                region.crop.height,
            );
        } else {
            renderTarget.viewport.set(
                -region.crop.x,
                -region.crop.y,
                region.drawingBuffer.width,
                region.drawingBuffer.height,
            );
        }
        renderTarget.scissor.set(0, 0, region.crop.width, region.crop.height);
        renderTarget.scissorTest = true;
        gl.setRenderTarget(renderTarget);
        gl.setClearColor(0x000000, 0);
        gl.clear(true, false, false);
        gl.render(maskScene, camera);
    } finally {
        if (cropCamera) {
            cropCamera.view = previousView;
            if (
                cropCamera instanceof PerspectiveCamera &&
                previousAspect !== undefined
            ) {
                cropCamera.aspect = previousAspect;
            }
            cropCamera.updateProjectionMatrix();
        }
        hideMaterials();
        maskScene.children = [];
        camera.layers.mask = previousCameraLayers;
        restoreRenderTarget();
        gl.setClearColor(previousClearColor, previousClearAlpha);
        gl.autoClear = previousAutoClear;
    }
}

function renderHorizontalDistance({
    camera,
    gl,
    material,
    mesh,
    region,
    renderTarget,
    scene,
}: {
    camera: OrthographicCamera;
    gl: SceneRenderer;
    material: Material;
    mesh: Mesh;
    region: HoverOutlineRegion;
    renderTarget: WebGLRenderTarget;
    scene: Scene;
}) {
    const previousAutoClear = gl.autoClear;
    const previousMaterial = mesh.material;
    const restoreRenderTarget = saveRenderTarget(gl);

    try {
        gl.autoClear = false;
        mesh.material = material;
        renderTarget.viewport.set(0, 0, region.crop.width, region.crop.height);
        renderTarget.scissor.set(0, 0, region.crop.width, region.crop.height);
        renderTarget.scissorTest = true;
        gl.setRenderTarget(renderTarget);
        gl.render(scene, camera);
    } finally {
        mesh.material = previousMaterial;
        restoreRenderTarget();
        gl.autoClear = previousAutoClear;
    }
}

function renderOutlineComposite({
    camera,
    gl,
    material,
    mesh,
    scene,
}: {
    camera: OrthographicCamera;
    gl: SceneRenderer;
    material: Material;
    mesh: Mesh;
    scene: Scene;
}) {
    const previousAutoClear = gl.autoClear;
    const previousMaterial = mesh.material;

    try {
        gl.autoClear = false;
        mesh.material = material;
        gl.render(scene, camera);
    } finally {
        mesh.material = previousMaterial;
        gl.autoClear = previousAutoClear;
    }
}

function useOutlinePipeline(
    native: boolean,
    targets: ReturnType<typeof useOutlineRenderTargets>,
) {
    const horizontalDistanceMaterial = useMemo(
        () =>
            native
                ? nativeGarden().createNativeOutlineHorizontal(
                      targets.mask.texture,
                  )
                : createHorizontalDistanceMaterial(),
        [native, targets],
    );
    const outlineMaterial = useMemo(
        () =>
            native
                ? nativeGarden().createNativeOutlineComposite(
                      targets.mask.texture,
                      targets.horizontalDistance.texture,
                  )
                : createOutlineMaterial(),
        [native, targets],
    );

    const overlay = useMemo(() => {
        const scene = new Scene();
        const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const geometry = new PlaneGeometry(1, 1);
        const mesh = new Mesh(geometry, outlineMaterial);
        mesh.frustumCulled = false;
        scene.add(mesh);
        return { camera, geometry, mesh, scene };
    }, [outlineMaterial]);

    useEffect(
        () => () => {
            overlay.geometry.dispose();
            horizontalDistanceMaterial.dispose();
            outlineMaterial.dispose();
        },
        [horizontalDistanceMaterial, outlineMaterial, overlay],
    );

    return {
        ...overlay,
        horizontalDistanceMaterial,
        outlineMaterial,
    };
}

function createOutlineRenderTarget(name: string) {
    const renderTarget = new WebGLRenderTarget(1, 1, {
        depthBuffer: false,
        format: RedFormat,
        magFilter: NearestFilter,
        minFilter: NearestFilter,
        stencilBuffer: false,
        type: UnsignedByteType,
    });
    renderTarget.texture.name = name;
    renderTarget.texture.generateMipmaps = false;
    return renderTarget;
}

function useOutlineRenderTargets() {
    const renderTargets = useMemo(
        () => ({
            horizontalDistance: createOutlineRenderTarget(
                'HoverOutline.HorizontalDistance',
            ),
            mask: createOutlineRenderTarget('HoverOutline.Mask'),
        }),
        [],
    );

    useEffect(
        () => () => {
            renderTargets.horizontalDistance.dispose();
            renderTargets.mask.dispose();
        },
        [renderTargets],
    );

    return renderTargets;
}

/** Starts linking the programs of all three passes, to be read once ready. */
function linkOutlinePrograms({
    camera,
    gl,
    horizontalDistanceMaterial,
    maskScene,
    mesh,
    outlineMaterial,
    renderTargets,
    scene,
}: {
    camera: OrthographicCamera;
    gl: SceneRenderer;
    horizontalDistanceMaterial: Material;
    maskScene: Scene;
    mesh: Mesh;
    outlineMaterial: Material;
    renderTargets: ReturnType<typeof useOutlineRenderTargets>;
    scene: Scene;
}) {
    if (isWebGpuRenderer(gl) || gl.getContext().isContextLost()) return;
    const previousMaterial = mesh.material;
    const restoreRenderTarget = saveRenderTarget(gl);
    const linking: Material[] = [];
    const link = (
        material: Material | null,
        renderTarget: WebGLRenderTarget | null,
        targetScene: Scene,
    ) => {
        if (!material) return;
        // The target picks the program's color space, the scene its lights.
        gl.setRenderTarget(renderTarget);
        mesh.material = material;
        gl.compile(mesh, camera, targetScene);
        linking.push(material);
    };

    try {
        link(maskScene.overrideMaterial, renderTargets.mask, maskScene);
        link(
            horizontalDistanceMaterial,
            renderTargets.horizontalDistance,
            scene,
        );
        link(outlineMaterial, null, scene);
    } finally {
        mesh.material = previousMaterial;
        restoreRenderTarget();
    }
    readMaterialsOnceLinked(gl, linking);
}

export function HoverOutlineProvider({ children }: PropsWithChildren) {
    const registry = useHoverOutlineRegistry();

    return (
        <HoverOutlineContext.Provider value={registry}>
            {children}
        </HoverOutlineContext.Provider>
    );
}

type HoverOutlineProps = PropsWithChildren<{
    color?: string;
    hovered?: boolean;
    /** The placed instance represented by an invisible outline proxy. */
    instanceId?: string;
    /** Opts rigid proxy geometry into mask reuse; change when its silhouette can change. */
    maskContentKey?: unknown;
    opacity?: number;
    /**
     * Grows the target while it is outlined. Defaults to plain hover outlines
     * (priority 0); pickup and highlight outlines mark a block without
     * resizing it.
     */
    pop?: boolean;
    priority?: number;
    thickness?: number;
}>;

function hasVisibleMaterial(object: Object3D) {
    if (!hasMaterial(object) || !object.material) return false;
    if (!Array.isArray(object.material)) return object.material.visible;
    for (const material of object.material) if (material.visible) return true;
    return false;
}

function hasVisibleHoverContent(root: Object3D) {
    let visible = false;
    root.traverseVisible((child) => {
        if (!visible) visible = hasVisibleMaterial(child);
    });
    return visible;
}

const hoverPopBounds = new Box3();
const hoverPopPartBounds = new Box3();
/** Transforms from the pop group to each depth of its content, reused. */
const hoverPopDepthMatrices: Matrix4[] = [];

/**
 * Grows `hoverPopBounds` by the drawn content below `parent`, in the pop
 * group's own space. It composes local matrices only, so it neither reads
 * nor writes world matrices and allocates nothing once warm.
 */
function addHoverPopBounds(
    parent: Object3D,
    parentMatrix: Matrix4 | null,
    depth: number,
) {
    let matrix = hoverPopDepthMatrices[depth];
    if (!matrix) {
        matrix = new Matrix4();
        hoverPopDepthMatrices[depth] = matrix;
    }
    for (const child of parent.children) {
        if (!child.visible) continue;
        if (child.matrixAutoUpdate) child.updateMatrix();
        if (parentMatrix) matrix.multiplyMatrices(parentMatrix, child.matrix);
        else matrix.copy(child.matrix);
        const geometry: unknown = Reflect.get(child, 'geometry');
        if (geometry instanceof BufferGeometry && hasVisibleMaterial(child)) {
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            if (geometry.boundingBox)
                hoverPopBounds.union(
                    hoverPopPartBounds
                        .copy(geometry.boundingBox)
                        .applyMatrix4(matrix),
                );
        }
        addHoverPopBounds(child, matrix, depth + 1);
    }
}

/**
 * Centre of the footprint of the drawn content at rest, in the pop group's
 * own space, written to `pivot`. That is the point the pop keeps fixed: the
 * group scales about it, so it reads the same at any point of the pop.
 * Hidden helpers such as unused weather overlays are skipped. With nothing
 * drawn, `pivot` keeps its last value.
 */
function resolveHoverPopPivot(group: Group, pivot: [number, number, number]) {
    hoverPopBounds.makeEmpty();
    if (group.visible) addHoverPopBounds(group, null, 0);
    if (hoverPopBounds.isEmpty()) return;
    pivot[0] = (hoverPopBounds.min.x + hoverPopBounds.max.x) / 2;
    pivot[1] = hoverPopBounds.min.y;
    pivot[2] = (hoverPopBounds.min.z + hoverPopBounds.max.z) / 2;
}

function applyHoverPop(group: Group, scale: number, pivot: BouncePivot) {
    const transform = popTransform(scale, pivot);
    group.position.set(
        transform.positionX,
        transform.positionY,
        transform.positionZ,
    );
    group.scale.setScalar(transform.scale);
}

/**
 * Runs one hover pop. A single scene spring scales the toy, and on every
 * frame the scene renders the group shifts by `(1 - scale) * pivot`, so the
 * toy grows about the point it stands on now, even when it moves itself,
 * such as a rolling beach ball. Mounted from a pop until the toy is back at
 * rest: a toy that is not popped holds no springs and does no frame work.
 */
function HoverPopMotion({
    groupRef,
    onSettle,
    popped,
}: {
    groupRef: { readonly current: Group | null };
    onSettle: () => void;
    popped: boolean;
}) {
    const requestRender = useSceneRenderRequest();
    const requestRenderRef = useRef(requestRender);
    requestRenderRef.current = requestRender;
    const pivotRef = useRef<[number, number, number]>([0, 0, 0]);
    const [{ scale }, api] = useSpring(() => ({
        from: { scale: 1 },
        config: hoverPopConfig,
    }));

    useLayoutEffect(() => {
        void api.start({ scale: popped ? hoverPopScale : 1 });
    }, [api, popped]);

    // A pop cut short, as by reduced motion, puts the toy back at once.
    useLayoutEffect(
        () => () => {
            const group = groupRef.current;
            if (!group || group.scale.x === 1) return;
            applyHoverPop(group, 1, pivotRef.current);
            requestRenderRef.current('hover-pop');
        },
        [groupRef],
    );

    useSceneFrame(() => {
        const group = groupRef.current;
        if (!group) return;
        resolveHoverPopPivot(group, pivotRef.current);
        const value = scale.get();
        applyHoverPop(group, value, pivotRef.current);
        if (!popped && value === 1 && scale.idle) onSettle();
    });
    return null;
}

type HoverPopState = 'popped' | 'rest' | 'settling';

/**
 * Hover pop: the outlined toy grows to `hoverPopScale` about the point it
 * stands on and springs back when the pointer leaves. Proxy outlines, whose
 * meshes are invisible stand-ins for an instanced block, keep their size so
 * the outline stays on the block that is actually drawn.
 */
function HoverPop({
    active,
    children,
}: PropsWithChildren<{ active: boolean }>) {
    const groupRef = useRef<Group>(null);
    const reducedMotion = usePrefersReducedMotion();
    const [state, setState] = useState<HoverPopState>('rest');
    const settle = useCallback(
        () =>
            setState((current) => (current === 'settling' ? 'rest' : current)),
        [],
    );

    useLayoutEffect(() => {
        const group = groupRef.current;
        const pop =
            active &&
            !reducedMotion &&
            group !== null &&
            hasVisibleHoverContent(group);
        setState((current) => {
            if (pop) return 'popped';
            return current === 'rest' || reducedMotion ? 'rest' : 'settling';
        });
    }, [active, reducedMotion]);

    return (
        <group ref={groupRef} name="Animation:HoverPop">
            {children}
            {state === 'rest' ? null : (
                <HoverPopMotion
                    groupRef={groupRef}
                    onSettle={settle}
                    popped={state === 'popped'}
                />
            )}
        </group>
    );
}

export function HoverOutline({
    children,
    color = 'white',
    hovered = false,
    instanceId,
    maskContentKey,
    opacity = 1,
    pop,
    priority = 0,
    thickness = 5,
}: HoverOutlineProps) {
    const ref = useRef<Group>(null);
    const registry = useContext(HoverOutlineContext);
    const id = useTargetId();
    const clampedThickness = Math.min(
        Math.max(thickness, 1),
        maxOutlineThickness,
    );

    useLayoutEffect(() => {
        if (!registry || !ref.current) {
            return;
        }

        registry.setTarget(id, {
            active: hovered,
            color,
            contentKey: maskContentKey,
            instanceId,
            object: ref.current,
            opacity,
            priority,
            thickness: clampedThickness,
        });

        return () => registry.deleteTarget(id);
    }, [
        clampedThickness,
        color,
        hovered,
        id,
        instanceId,
        maskContentKey,
        opacity,
        priority,
        registry,
    ]);

    return (
        <group ref={ref} name="Interaction:HoverOutlineTarget">
            <HoverPop active={hovered && (pop ?? priority <= 0)}>
                {children}
            </HoverPop>
        </group>
    );
}

export function HoverOutlineEffect() {
    const registry = useContext(HoverOutlineContext);
    const camera = useThree((state) => state.camera);
    const drawingBufferSize = useMemo(() => new Vector2(), []);
    const gl = useThree<SceneRenderer>((state) => state.renderer);
    const native = isWebGpuRenderer(gl);
    const requestRender = useSceneRenderRequest();
    const maskScene = useMemo(createMaskScene, []);
    const renderTargets = useOutlineRenderTargets();
    const {
        camera: outlineCamera,
        horizontalDistanceMaterial,
        mesh: outlineMesh,
        outlineMaterial,
        scene: outlineScene,
    } = useOutlinePipeline(native, renderTargets);
    const scene = useThree((state) => state.scene);
    const screenBoundsScratch = useMemo<ScreenBoundsScratch>(
        () => ({ box: new Box3(), point: new Vector3() }),
        [],
    );
    const registryVersion = useSyncExternalStore(
        registry?.subscribe ?? noopSubscribe,
        registry?.getSnapshot ?? zeroSnapshot,
        zeroSnapshot,
    );
    const hasActiveTargets = (registry?.getActiveTargets().length ?? 0) > 0;
    const passCountsRef = useRef({
        cacheBypass: 0,
        cacheHit: 0,
        cacheMiss: 0,
        composite: 0,
        horizontal: 0,
        mask: 0,
    });
    const maskCacheRef = useRef<HoverOutlineMaskCacheEntry | null>(null);
    const invalidateMaskCache = useCallback(() => {
        maskCacheRef.current = null;
    }, []);
    const publishProfileMetadata =
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith('/debug/profile/game');
    const wasActiveRef = useRef(false);
    const linkPrograms = useCallback(
        () =>
            linkOutlinePrograms({
                camera: outlineCamera,
                gl,
                horizontalDistanceMaterial,
                maskScene,
                mesh: outlineMesh,
                outlineMaterial,
                renderTargets,
                scene: outlineScene,
            }),
        [
            gl,
            horizontalDistanceMaterial,
            maskScene,
            outlineCamera,
            outlineMaterial,
            outlineMesh,
            outlineScene,
            renderTargets,
        ],
    );
    // The first hover would otherwise wait for the driver, and can come as
    // soon as the garden shows. Without a target there is nothing to outline.
    useSettledGardenEffect(linkPrograms, registryVersion > 0, {
        atReveal: true,
    });

    useEffect(() => () => maskScene.overrideMaterial?.dispose(), [maskScene]);

    useEffect(() => {
        const canvas = gl.domElement;
        const handleContextLost = () => {
            invalidateMaskCache();
            // The restored context could not delete the lost one's textures.
            renderTargets.horizontalDistance.dispose();
            renderTargets.mask.dispose();
        };
        canvas.addEventListener('webglcontextlost', handleContextLost);
        canvas.addEventListener('webglcontextrestored', invalidateMaskCache);

        return () => {
            invalidateMaskCache();
            canvas.removeEventListener('webglcontextlost', handleContextLost);
            canvas.removeEventListener(
                'webglcontextrestored',
                invalidateMaskCache,
            );
        };
    }, [gl, invalidateMaskCache, renderTargets]);

    useSceneResume(invalidateMaskCache);

    useEffect(() => {
        if (!registry) invalidateMaskCache();
        return invalidateMaskCache;
    }, [invalidateMaskCache, registry]);

    useSceneAfterFrame(
        useCallback(() => {
            const opaquePreview =
                gl.domElement instanceof HTMLCanvasElement
                    ? gl.domElement.dataset.gardenOpaqueRenderer
                    : undefined;
            if (
                !registry ||
                !hasActiveTargets ||
                opaquePreview === 'webgpu' ||
                opaquePreview === 'webgl'
            ) {
                return;
            }
            const targets = registry.getActiveTargets();
            if (targets.length === 0) {
                maskCacheRef.current = null;
                if (publishProfileMetadata) {
                    updateGameProfileMetadata({
                        hoverOutlineActiveTargetCount: 0,
                        hoverOutlineCropClippedCount: 0,
                        hoverOutlineCropPixelCount: 0,
                        hoverOutlineMaskCacheEligibleTargetCount: 0,
                        hoverOutlineRoiRatio: 0,
                        hoverOutlineStyleGroupCount: 0,
                        hoverOutlineThickness: 0,
                    });
                }
                return;
            }
            gl.getDrawingBufferSize(drawingBufferSize);

            const targetsByStyle = new Map<string, HoverOutlineTarget[]>();
            for (const target of targets) {
                const key = [
                    target.priority,
                    target.color,
                    target.opacity,
                    target.thickness,
                ].join('|');
                const targetGroup = targetsByStyle.get(key);
                if (targetGroup) {
                    targetGroup.push(target);
                } else {
                    targetsByStyle.set(key, [target]);
                }
            }

            const targetGroups = Array.from(
                targetsByStyle.values(),
                registry.resolveAnimatedTargets,
            ).sort((left, right) => {
                const leftTarget = left[0];
                const rightTarget = right[0];
                return (
                    (leftTarget?.priority ?? 0) - (rightTarget?.priority ?? 0)
                );
            });

            const cacheEntry = maskCacheRef.current;
            const cacheTargetGroup =
                targetGroups.length === 1 ? targetGroups[0] : undefined;
            let reusePreparedMask =
                cacheEntry !== null &&
                cacheTargetGroup !== undefined &&
                hoverOutlineMaskCacheSnapshotMatches(cacheEntry.snapshot, {
                    camera,
                    drawingBufferHeight: drawingBufferSize.y,
                    drawingBufferWidth: drawingBufferSize.x,
                    registryVersion,
                    scene,
                    targets: cacheTargetGroup,
                });
            const preparedGroups: PreparedHoverOutlineGroup[] = [];
            if (reusePreparedMask && cacheEntry) {
                preparedGroups.push(cacheEntry.group);
            } else {
                maskCacheRef.current = null;
                for (const targetGroup of targetGroups) {
                    const [firstTarget] = targetGroup;
                    if (!firstTarget) {
                        continue;
                    }
                    const normalizedBounds = getOutlineNormalizedBounds({
                        camera,
                        scratch: screenBoundsScratch,
                        targets: targetGroup,
                    });
                    if (!normalizedBounds) {
                        continue;
                    }
                    const region = resolveHoverOutlineRegion({
                        bounds: normalizedBounds,
                        drawingBufferHeight: drawingBufferSize.y,
                        drawingBufferWidth: drawingBufferSize.x,
                        thickness: firstTarget.thickness,
                    });
                    if (!region) {
                        continue;
                    }
                    preparedGroups.push({
                        firstTarget,
                        region,
                        targets: targetGroup,
                    });
                }
            }

            if (preparedGroups.length === 0) {
                maskCacheRef.current = null;
                if (publishProfileMetadata) {
                    updateGameProfileMetadata({
                        hoverOutlineActiveTargetCount: 0,
                        hoverOutlineCropClippedCount: 0,
                        hoverOutlineCropPixelCount: 0,
                        hoverOutlineDrawingBufferPixelCount:
                            drawingBufferSize.x * drawingBufferSize.y,
                        hoverOutlineMaskCacheEligibleTargetCount: 0,
                        hoverOutlineRoiRatio: 0,
                        hoverOutlineStyleGroupCount: 0,
                        hoverOutlineThickness: 0,
                    });
                }
                return;
            }

            const allocationWidth = Math.max(
                ...preparedGroups.map(
                    ({ region }) => region.allocationCapacity.width,
                ),
            );
            const allocationHeight = Math.max(
                ...preparedGroups.map(
                    ({ region }) => region.allocationCapacity.height,
                ),
            );
            for (const renderTarget of [
                renderTargets.mask,
                renderTargets.horizontalDistance,
            ]) {
                if (
                    renderTarget.width !== allocationWidth ||
                    renderTarget.height !== allocationHeight
                ) {
                    renderTarget.setSize(allocationWidth, allocationHeight);
                    maskCacheRef.current = null;
                    reusePreparedMask = false;
                }
            }

            const cacheMissGroup =
                !reusePreparedMask && preparedGroups.length === 1
                    ? preparedGroups[0]
                    : undefined;
            const cacheMissSnapshot = cacheMissGroup
                ? captureHoverOutlineMaskCacheSnapshot({
                      camera,
                      drawingBufferHeight: drawingBufferSize.y,
                      drawingBufferWidth: drawingBufferSize.x,
                      registryVersion,
                      scene,
                      targets: cacheMissGroup.targets,
                  })
                : null;

            let cropClippedCount = 0;
            let cropPixelCount = 0;
            let kernelSampleCount = 0;
            let maximumThickness = 0;
            let renderedTargetCount = 0;
            for (const {
                firstTarget,
                region,
                targets: targetGroup,
            } of preparedGroups) {
                const radius = Math.ceil(firstTarget.thickness);

                if (reusePreparedMask) {
                    passCountsRef.current.cacheHit += 1;
                } else {
                    renderMask({
                        camera,
                        gl,
                        maskScene,
                        region,
                        renderTarget: renderTargets.mask,
                        scene,
                        targets: targetGroup,
                    });
                    passCountsRef.current.mask += 1;

                    horizontalDistanceMaterial.uniforms.maskTexture.value =
                        renderTargets.mask.texture;
                    horizontalDistanceMaterial.uniforms.cropSize.value.set(
                        region.crop.width,
                        region.crop.height,
                    );
                    horizontalDistanceMaterial.uniforms.radius.value = radius;
                    renderHorizontalDistance({
                        camera: outlineCamera,
                        gl,
                        material: horizontalDistanceMaterial,
                        mesh: outlineMesh,
                        region,
                        renderTarget: renderTargets.horizontalDistance,
                        scene: outlineScene,
                    });
                    passCountsRef.current.horizontal += 1;
                    if (cacheMissSnapshot) {
                        passCountsRef.current.cacheMiss += 1;
                    } else {
                        passCountsRef.current.cacheBypass += 1;
                    }
                }

                outlineMaterial.uniforms.maskTexture.value =
                    renderTargets.mask.texture;
                outlineMaterial.uniforms.horizontalDistanceTexture.value =
                    renderTargets.horizontalDistance.texture;
                outlineMaterial.uniforms.outlineColor.value.set(
                    firstTarget.color,
                );
                outlineMaterial.uniforms.opacity.value = firstTarget.opacity;
                outlineMaterial.uniforms.cropMin.value.set(
                    region.crop.x,
                    native
                        ? region.drawingBuffer.height - region.crop.maxY
                        : region.crop.y,
                );
                outlineMaterial.uniforms.cropSize.value.set(
                    region.crop.width,
                    region.crop.height,
                );
                outlineMaterial.uniforms.radius.value = radius;
                outlineMaterial.uniforms.screenMin.value.set(
                    region.crop.x / region.drawingBuffer.width,
                    region.crop.y / region.drawingBuffer.height,
                );
                outlineMaterial.uniforms.screenMax.value.set(
                    region.crop.maxX / region.drawingBuffer.width,
                    region.crop.maxY / region.drawingBuffer.height,
                );
                outlineMaterial.uniforms.thickness.value =
                    firstTarget.thickness;
                renderOutlineComposite({
                    camera: outlineCamera,
                    gl,
                    material: outlineMaterial,
                    mesh: outlineMesh,
                    scene: outlineScene,
                });
                passCountsRef.current.composite += 1;

                cropClippedCount += region.clipping.any ? 1 : 0;
                cropPixelCount += region.crop.width * region.crop.height;
                kernelSampleCount = Math.max(kernelSampleCount, radius * 4 + 3);
                maximumThickness = Math.max(
                    maximumThickness,
                    firstTarget.thickness,
                );
                renderedTargetCount += targetGroup.length;
            }

            if (!reusePreparedMask) {
                maskCacheRef.current =
                    cacheMissGroup && cacheMissSnapshot
                        ? {
                              group: cacheMissGroup,
                              snapshot: cacheMissSnapshot,
                          }
                        : null;
            }

            const drawingBufferPixelCount =
                drawingBufferSize.x * drawingBufferSize.y;
            const allocatedPixelCount = allocationWidth * allocationHeight;
            if (publishProfileMetadata) {
                updateGameProfileMetadata({
                    hoverOutlineActiveTargetCount: renderedTargetCount,
                    hoverOutlineAllocatedHeight: allocationHeight,
                    hoverOutlineAllocatedPixelCount: allocatedPixelCount,
                    hoverOutlineAllocatedWidth: allocationWidth,
                    hoverOutlineAllocationEstimatedBytes:
                        allocatedPixelCount * 2,
                    hoverOutlineCompositePassCount:
                        passCountsRef.current.composite,
                    hoverOutlineCropClippedCount: cropClippedCount,
                    hoverOutlineCropPixelCount: cropPixelCount,
                    hoverOutlineDrawingBufferPixelCount:
                        drawingBufferPixelCount,
                    hoverOutlineFormat: 'r8',
                    hoverOutlineHorizontalPassCount:
                        passCountsRef.current.horizontal,
                    hoverOutlineKernelSampleCount: kernelSampleCount,
                    hoverOutlineMaskPassCount: passCountsRef.current.mask,
                    hoverOutlineMaskCacheEligibleTargetCount:
                        maskCacheRef.current?.snapshot.targets.length ?? 0,
                    hoverOutlineMaskCacheBypassCount:
                        passCountsRef.current.cacheBypass,
                    hoverOutlineMaskCacheHitCount:
                        passCountsRef.current.cacheHit,
                    hoverOutlineMaskCacheMissCount:
                        passCountsRef.current.cacheMiss,
                    hoverOutlineMaxKernelSampleCount:
                        maxOutlineThickness * 4 + 3,
                    hoverOutlinePipeline:
                        'cropped-bounded-separable-r8-content-cache',
                    hoverOutlineRenderTargetCount: 2,
                    hoverOutlineRoiRatio:
                        cropPixelCount / drawingBufferPixelCount,
                    hoverOutlineStyleGroupCount: preparedGroups.length,
                    hoverOutlineThickness: maximumThickness,
                });
            }
        }, [
            camera,
            drawingBufferSize,
            gl,
            native,
            hasActiveTargets,
            horizontalDistanceMaterial,
            maskScene,
            outlineCamera,
            outlineMaterial,
            outlineMesh,
            outlineScene,
            publishProfileMetadata,
            registryVersion,
            renderTargets,
            registry,
            scene,
            screenBoundsScratch,
        ]),
        Boolean(registry && hasActiveTargets),
    );

    useEffect(() => {
        void registryVersion;
        if (wasActiveRef.current || hasActiveTargets) {
            requestRender('hover-outline-targets');
        }
        if (!hasActiveTargets) {
            invalidateMaskCache();
        }
        if (!hasActiveTargets && publishProfileMetadata) {
            updateGameProfileMetadata({
                hoverOutlineActiveTargetCount: 0,
                hoverOutlineCropClippedCount: 0,
                hoverOutlineCropPixelCount: 0,
                hoverOutlineMaskCacheEligibleTargetCount: 0,
                hoverOutlineRoiRatio: 0,
                hoverOutlineStyleGroupCount: 0,
                hoverOutlineThickness: 0,
            });
        }
        wasActiveRef.current = hasActiveTargets;
    }, [
        hasActiveTargets,
        invalidateMaskCache,
        publishProfileMetadata,
        registryVersion,
        requestRender,
    ]);

    return null;
}
