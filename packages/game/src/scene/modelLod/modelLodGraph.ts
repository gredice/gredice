import {
    InstancedMesh,
    type Material,
    Mesh,
    type Object3D,
    SkinnedMesh,
    Sphere,
} from 'three';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import {
    createSnowOverlayGeometry,
    getSnowOverlaySource,
} from '../../snow/createSnowOverlayGeometry';
import type { CameraFrame } from '../../spatial/cameraFrame';
import {
    canGenerateModelLod,
    getModelLodGeometries,
    getRenderedModelLodLevel,
    type ModelLodGeometries,
} from '../modelLodGeometries';
import {
    getModelLodRadius,
    getProceduralModelLod,
    type ModelDetailScales,
    type ModelLodLevel,
    modelDetailScaleFor,
    modelOverviewThreshold,
    projectedModelDiameter,
    selectModelLod,
} from './modelLod';
import type { ModelLodDebugMaterials } from './modelLodDebug';
import {
    createModelLodFadeMaterial,
    modelLodFadeSeconds,
    supportsModelLodFadeMaterial,
} from './modelLodFade';
import type { ModelLodFadeLinks } from './modelLodFadeLinks';
import type { ModelLodPass } from './modelLodScheduler';

type Surface = Material | Material[];

function mapMaterial(
    source: Surface,
    map: (material: Material) => Material,
): Surface {
    return Array.isArray(source) ? source.map(map) : map(source);
}

function supportsFade(source: Surface) {
    return Array.isArray(source)
        ? source.every(supportsModelLodFadeMaterial)
        : supportsModelLodFadeMaterial(source);
}

function isVisible(mesh: Mesh) {
    for (let node: Object3D | null = mesh; node; node = node.parent) {
        if (!node.visible) return false;
    }
    return true;
}

function updateModelWorldMatrix(object: Object3D, updated: Set<Object3D>) {
    if (updated.has(object)) return;
    if (object.parent) updateModelWorldMatrix(object.parent, updated);
    // A parent can move even if this object's local matrix is fixed.
    // Three still honors matrixWorldAutoUpdate for manually posed objects.
    object.updateWorldMatrix(false, false, true);
    updated.add(object);
}

function disposeMaterial(surface: Surface) {
    if (Array.isArray(surface)) {
        for (const material of surface) material.dispose();
    } else {
        surface.dispose();
    }
}

const transitionMeshes = new WeakSet<Mesh>();

/** Another draw of a mesh, to add as its child. It follows a skinned mesh's pose. */
function createOverlay(
    mesh: Mesh,
    geometry: Mesh['geometry'],
    material: Surface,
) {
    if (!(mesh instanceof SkinnedMesh)) return new Mesh(geometry, material);
    const overlay = new SkinnedMesh(geometry, material);
    overlay.bindMode = mesh.bindMode;
    overlay.bind(mesh.skeleton, mesh.bindMatrix);
    overlay.boundingBox = mesh.boundingBox;
    overlay.boundingSphere = mesh.boundingSphere;
    return overlay;
}

// A decorated model can opt into one shared tier for the visible mesh, its
// direct snow shell and its attachments. The same source can also be used
// elsewhere without these attachments.
type LinkedParts = {
    footprintRadius: number;
    setLevel: (level: ModelLodLevel) => void;
};
const linkedParts = new WeakMap<Mesh, LinkedParts>();

export function linkModelLodParts(mesh: Mesh, parts: LinkedParts) {
    linkedParts.set(mesh, parts);
    parts.setLevel(getRenderedModelLodLevel(mesh.geometry));
    return () => {
        linkedParts.delete(mesh);
    };
}

function startFade(
    mesh: Mesh,
    geometry: Mesh['geometry'],
    target: ModelLodLevel,
    webgpu: boolean,
    link?: ModelLodFadeLinks['add'],
) {
    const source = mesh.material;
    const progress = { value: 0 };
    const outgoing = mapMaterial(source, (m) =>
        createModelLodFadeMaterial(m, false, progress, webgpu),
    );
    const incoming = mapMaterial(source, (m) =>
        createModelLodFadeMaterial(m, true, progress, webgpu),
    );
    const next = createOverlay(mesh, geometry, incoming);
    // Both draws inherit the live animation or rig transform. Only the original
    // mesh participates in picking and casts into the shadow map during a fade.
    next.name = `${mesh.name}:ModelLodFade`;
    next.matrixAutoUpdate = false;
    next.raycast = () => {};
    next.receiveShadow = mesh.receiveShadow;
    next.renderOrder = mesh.renderOrder;
    next.layers.mask = mesh.layers.mask;
    transitionMeshes.add(next);
    // The mesh keeps its own material until the programs of the fade are
    // linked. Both directions share one program, so link only this draw.
    let linking = link?.(next);
    const start = () => {
        linking = undefined;
        mesh.material = outgoing;
        mesh.add(next);
    };
    if (!linking) start();
    return {
        incoming: next,
        progress,
        target,
        start,
        get linking() {
            return linking;
        },
        get surface() {
            return linking ? source : outgoing;
        },
        finish() {
            if (mesh.material === outgoing) mesh.material = source;
            mesh.remove(next);
            disposeMaterial(incoming);
            disposeMaterial(outgoing);
        },
    };
}

// These children borrow the live draw geometry and inherit the part's animation.
// Fade wireframes use the same complementary masks as their respective surfaces.
function attachDebugWireframes(
    mesh: Mesh,
    materials: ModelLodDebugMaterials,
    webgpu: boolean,
    fade?: ReturnType<typeof startFade>,
) {
    const geometry = mesh.geometry;
    const draws = (fade ? [mesh, fade.incoming] : [mesh]).map((draw, index) => {
        const base = materials[getRenderedModelLodLevel(draw.geometry)];
        const material = fade
            ? createModelLodFadeMaterial(
                  base,
                  index === 1,
                  fade.progress,
                  webgpu,
              )
            : base;
        const overlay = createOverlay(draw, draw.geometry, material);
        overlay.name = 'ModelLodDebugWireframe';
        overlay.matrixAutoUpdate = false;
        overlay.layers.mask = draw.layers.mask;
        overlay.renderOrder = draw.renderOrder + 1;
        overlay.frustumCulled = draw.frustumCulled;
        overlay.raycast = () => {};
        transitionMeshes.add(overlay);
        draw.add(overlay);
        return overlay;
    });
    return {
        geometry,
        materials,
        fade,
        release() {
            for (const draw of draws) {
                draw.removeFromParent();
                if (fade) disposeMaterial(draw.material);
            }
        },
    };
}

type TrackedPart = {
    source: Mesh['geometry'];
    radius: number;
    level: ModelLodLevel;
    target: ModelLodLevel;
    levels?: ModelLodGeometries;
    loading?: boolean;
    fade?: ReturnType<typeof startFade>;
    debug?: ReturnType<typeof attachDebugWireframes>;
};

/** Watches additions/removals (including suspended GLTFs) once; frames visit only eligible model parts. */
export function trackModelLodGroup(
    root: Object3D,
    requestFrame: () => void,
    webgpu = false,
    commitShadowCaster?: () => void,
) {
    const parts = new Map<Mesh, TrackedPart>();
    // R3F may attach a real GLTF geometry to an existing placeholder mesh, or
    // replace a tiny/unsupported part. Check identity before doing any LOD math.
    const dormant = new Map<Mesh, Mesh['geometry']>();
    const snowShells = new WeakMap<Object3D, Set<Mesh>>();
    const bounds = new Sphere();
    let dirty = true;
    let lastFrame: CameraFrame | undefined;
    let lastVersion = -1;
    let lastScale: ModelDetailScales | number = -1;
    let timeSinceMeasure = 0;
    let activeFade = false;
    let hadDebugMaterials = false;

    function setLevel(mesh: Mesh, part: TrackedPart, level: ModelLodLevel) {
        const geometry = part.levels?.[level] ?? part.source;
        part.level = level;
        if (mesh.geometry === geometry) return;
        mesh.geometry = geometry;
        const linked = linkedParts.get(mesh);
        linked?.setLevel(getRenderedModelLodLevel(geometry));
        if (mesh.castShadow && (linked || getProceduralModelLod(part.source)))
            commitShadowCaster?.();
    }

    function trackPart(mesh: Mesh) {
        const source = mesh.geometry;
        if (
            mesh instanceof InstancedMesh ||
            (mesh instanceof SkinnedMesh && !canGenerateModelLod(source))
        )
            return;
        if (mesh.parent) {
            const siblings = snowShells.get(mesh.parent);
            if (getSnowOverlaySource(source)) {
                if (siblings) siblings.add(mesh);
                else snowShells.set(mesh.parent, new Set([mesh]));
                dirty = true;
            } else if (siblings?.delete(mesh)) dirty = true;
        }
        const radius = getModelLodRadius(source);
        if (!radius || !canGenerateModelLod(source)) {
            dormant.set(mesh, source);
            return;
        }
        dormant.delete(mesh);
        if (!source.boundingSphere) source.computeBoundingSphere();
        parts.set(mesh, { source, radius, level: 0, target: 0 });
        dirty = true;
    }

    function attach(object: Object3D) {
        if (object instanceof Mesh) {
            if (transitionMeshes.has(object)) return;
            trackPart(object);
        }
        object.addEventListener('childadded', onAdd);
        object.addEventListener('childremoved', onRemove);
        for (const child of object.children) attach(child);
    }

    function release(mesh: Mesh, part: TrackedPart) {
        const displayed = part.levels?.[part.level] ?? part.source;
        part.debug?.release();
        part.fade?.finish();
        // A React commit can supply new geometry/material while a fade is running.
        if (mesh.geometry === displayed && displayed !== part.source) {
            const shell = findSnowShell(mesh, part);
            if (shell && getSnowOverlaySource(shell.geometry) === displayed)
                shell.geometry = createSnowOverlayGeometry(part.source);
            mesh.geometry = part.source;
        }
        linkedParts.get(mesh)?.setLevel(0);
        parts.delete(mesh);
    }

    function detach(object: Object3D, parent = object.parent) {
        object.removeEventListener('childadded', onAdd);
        object.removeEventListener('childremoved', onRemove);
        if (object instanceof Mesh) {
            if (parent && snowShells.get(parent)?.delete(object)) dirty = true;
            dormant.delete(object);
            const part = parts.get(object);
            if (part) release(object, part);
        }
        for (const child of object.children) detach(child);
    }

    function onAdd({ child }: { child: Object3D }) {
        if (child instanceof Mesh && transitionMeshes.has(child)) return;
        const wasDirty = dirty;
        attach(child);
        if (!wasDirty && dirty) requestFrame();
    }
    function onRemove({
        child,
        target,
    }: {
        child: Object3D;
        target: Object3D;
    }) {
        if (child instanceof Mesh && transitionMeshes.has(child)) return;
        const wasDirty = dirty;
        detach(child, target);
        if (!wasDirty && dirty) requestFrame();
    }

    function findSnowShell(mesh: Mesh, { source, levels }: TrackedPart) {
        // Most shells are children of the mesh they cover. Tree and bush
        // canopies mount their shell beside a vertex-coloured geometry clone.
        // BufferGeometry.clone() retains the source's userData by reference.
        const children = snowShells.get(mesh);
        if (children) {
            for (const shell of children) {
                const covered = getSnowOverlaySource(shell.geometry);
                if (
                    (shell.visible || linkedParts.has(mesh)) &&
                    (covered?.userData === source.userData ||
                        (covered && levels?.includes(covered)))
                )
                    return shell;
            }
        }
        const siblings = mesh.parent && snowShells.get(mesh.parent);
        if (!siblings) return;
        for (const shell of siblings) {
            if (
                shell.visible &&
                getSnowOverlaySource(shell.geometry)?.userData ===
                    source.userData &&
                shell.position.equals(mesh.position) &&
                shell.quaternion.equals(mesh.quaternion) &&
                shell.scale.equals(mesh.scale)
            )
                return shell;
        }
    }

    function measure(
        mesh: Mesh,
        part: TrackedPart,
        frame: CameraFrame,
        detailScale: number,
        updatedMatrices: Set<Object3D>,
    ) {
        const sphere = part.source.boundingSphere;
        if (!sphere || !isVisible(mesh)) return;
        updateModelWorldMatrix(mesh, updatedMatrices);
        bounds.center.copy(sphere.center).applyMatrix4(mesh.matrixWorld);
        const scale = mesh.matrixWorld.getMaxScaleOnAxis();
        bounds.radius = scale * part.radius;
        if (!frame.frustum.intersectsSphere(bounds)) return;
        const pixels = projectedModelDiameter(
            frame,
            bounds.center,
            scale * (linkedParts.get(mesh)?.footprintRadius ?? part.radius),
        );
        part.target = selectModelLod(
            pixels,
            detailScale,
            part.target,
            modelOverviewThreshold(part.source, frame, detailScale),
        );
        if (
            part.target === 0 ||
            part.levels ||
            part.loading ||
            !supportsFade(mesh.material)
        )
            return;
        part.loading = true;
        void getModelLodGeometries(part.source).then((levels) => {
            if (parts.get(mesh) !== part) return;
            part.levels = levels;
            dirty = true;
            requestFrame();
        });
    }

    function update(
        frame: CameraFrame,
        delta: number,
        detailScale: ModelDetailScales | number,
        debugMaterials?: ModelLodDebugMaterials,
        updatedMatrices = new Set<Object3D>(),
        pass?: ModelLodPass,
    ) {
        for (const [mesh, previous] of dormant) {
            if (mesh.geometry !== previous) trackPart(mesh);
        }
        timeSinceMeasure += delta;
        // Actors can move or change scale while the camera stands still.
        const shouldMeasure = pass
            ? !pass.advancing
            : dirty ||
              frame !== lastFrame ||
              frame.version !== lastVersion ||
              detailScale !== lastScale ||
              timeSinceMeasure >= 0.125;
        if (shouldMeasure) {
            timeSinceMeasure = 0;
            lastFrame = frame;
            lastVersion = frame.version;
            lastScale = detailScale;
            dirty = false;
        }
        let fading = false;
        for (const [mesh, part] of parts) {
            const displayed = part.levels?.[part.level] ?? part.source;
            if (mesh.geometry !== displayed) {
                release(mesh, part);
                trackPart(mesh);
                continue;
            }
            // Some eligible models have no cheaper topology. Keep their authored
            // level available to the inspector without further projection tests.
            if (part.levels?.[2] === part.source) continue;
            if (!shouldMeasure && !activeFade && !dirty) continue;
            if (part.fade && mesh.material !== part.fade.surface) {
                part.fade.finish();
                part.fade = undefined;
            }
            const shell = findSnowShell(mesh, part);
            const linkedSnow =
                shell && shell.parent === mesh && linkedParts.has(mesh);
            if (
                (shell && !linkedSnow) ||
                (!part.fade && !supportsFade(mesh.material))
            ) {
                part.fade?.finish();
                part.fade = undefined;
                setLevel(mesh, part, 0);
                part.target = 0;
                continue;
            }
            // An in-flight fade may reverse with an actor or a zoom gesture.
            // Only its two existing draws need a projection during motion.
            if (shouldMeasure || (pass?.advancing ? part.fade : dirty))
                measure(
                    mesh,
                    part,
                    frame,
                    modelDetailScaleFor(part.source, detailScale),
                    updatedMatrices,
                );
            const levels = part.levels;
            if (!levels) continue;
            if (shell && linkedSnow) {
                // Snow shaders have no complementary fade mask. Commit the
                // surface and its cached shell together, including when snow
                // arrives at a fixed zoom or partway through a dry fade.
                part.fade?.finish();
                part.fade = undefined;
                if (part.target !== part.level && (!pass || pass.admit()))
                    setLevel(mesh, part, part.target);
                if (getSnowOverlaySource(shell.geometry) !== mesh.geometry)
                    shell.geometry = createSnowOverlayGeometry(mesh.geometry);
                continue;
            }
            if (part.fade?.linking) {
                const { incoming, linking, target } = part.fade;
                const link =
                    levels[part.target] === incoming.geometry
                        ? linking()
                        : undefined;
                if (link === 'linked') {
                    part.fade.start();
                } else if (link !== 'linking') {
                    part.fade.finish();
                    part.fade = undefined;
                    if (link === 'late') setLevel(mesh, part, target);
                }
            } else if (part.fade) {
                const { progress, target } = part.fade;
                const reverse = levels[part.target] === displayed;
                progress.value +=
                    (reverse ? -delta : delta) / modelLodFadeSeconds;
                if (progress.value <= 0 || progress.value >= 1) {
                    if (progress.value >= 1) {
                        setLevel(mesh, part, target);
                    }
                    part.fade.finish();
                    part.fade = undefined;
                }
            }
            if (
                !part.fade &&
                levels[part.target] !== mesh.geometry &&
                (!pass || pass.admit())
            ) {
                if (readReducedMotion() || pass?.covered) {
                    setLevel(mesh, part, part.target);
                } else {
                    part.fade = startFade(
                        mesh,
                        levels[part.target],
                        part.target,
                        webgpu,
                        pass?.link,
                    );
                }
            }
            if (part.fade) fading = true;
        }
        if (debugMaterials || hadDebugMaterials) {
            for (const [mesh, part] of parts) {
                const materials =
                    debugMaterials && supportsFade(mesh.material)
                        ? debugMaterials
                        : undefined;
                if (
                    materials &&
                    part.debug?.materials === materials &&
                    part.debug.geometry === mesh.geometry &&
                    part.debug.fade === part.fade
                )
                    continue;
                part.debug?.release();
                part.debug = materials
                    ? attachDebugWireframes(mesh, materials, webgpu, part.fade)
                    : undefined;
            }
        }
        hadDebugMaterials = Boolean(debugMaterials);
        activeFade = fading;
        return activeFade;
    }

    attach(root);
    return { update, dispose: () => detach(root) };
}
