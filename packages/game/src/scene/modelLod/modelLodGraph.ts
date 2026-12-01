import {
    InstancedMesh,
    type Material,
    Mesh,
    type Object3D,
    SkinnedMesh,
    Sphere,
} from 'three';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { CameraFrame } from '../../spatial/cameraFrame';
import {
    canGenerateModelLod,
    getModelLodGeometries,
    getRenderedModelLodLevel,
    type ModelLodGeometries,
} from '../modelLodGeometries';
import {
    getModelLodRadius,
    type ModelLodLevel,
    projectedModelDiameter,
    selectModelLod,
} from './modelLod';
import type { ModelLodDebugMaterials } from './modelLodDebug';
import {
    createModelLodFadeMaterial,
    modelLodFadeSeconds,
    supportsModelLodFadeMaterial,
} from './modelLodFade';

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

function disposeMaterial(surface: Surface) {
    if (Array.isArray(surface)) {
        for (const material of surface) material.dispose();
    } else {
        surface.dispose();
    }
}

const transitionMeshes = new WeakSet<Mesh>();

function startFade(
    mesh: Mesh,
    geometry: Mesh['geometry'],
    target: ModelLodLevel,
) {
    const source = mesh.material;
    const progress = { value: 0 };
    const outgoing = mapMaterial(source, (m) =>
        createModelLodFadeMaterial(m, false, progress),
    );
    const incoming = mapMaterial(source, (m) =>
        createModelLodFadeMaterial(m, true, progress),
    );
    const next = new Mesh(geometry, incoming);
    // Both draws inherit the live animation or rig transform. Only the original
    // mesh participates in picking and casts into the shadow map during a fade.
    next.name = `${mesh.name}:ModelLodFade`;
    next.raycast = () => {};
    next.receiveShadow = mesh.receiveShadow;
    next.renderOrder = mesh.renderOrder;
    next.layers.mask = mesh.layers.mask;
    transitionMeshes.add(next);
    mesh.material = outgoing;
    mesh.add(next);
    return {
        outgoing,
        incoming: next,
        progress,
        target,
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
    fade?: ReturnType<typeof startFade>,
) {
    const geometry = mesh.geometry;
    const draws = (fade ? [mesh, fade.incoming] : [mesh]).map((draw, index) => {
        const base = materials[getRenderedModelLodLevel(draw.geometry)];
        const material = fade
            ? createModelLodFadeMaterial(base, index === 1, fade.progress)
            : base;
        const overlay = new Mesh(draw.geometry, material);
        overlay.name = 'ModelLodDebugWireframe';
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
                if (fade) draw.material.dispose();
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
export function trackModelLodGroup(root: Object3D, requestFrame: () => void) {
    const parts = new Map<Mesh, TrackedPart>();
    // R3F may attach a real GLTF geometry to an existing placeholder mesh, or
    // replace a tiny/unsupported part. Check identity before doing any LOD math.
    const dormant = new Map<Mesh, Mesh['geometry']>();
    const bounds = new Sphere();
    let dirty = true;
    let lastFrame: CameraFrame | undefined;
    let lastVersion = -1;
    let lastScale = -1;
    let timeSinceMeasure = 0;
    let activeFade = false;
    let hadDebugMaterials = false;

    function trackPart(mesh: Mesh) {
        if (mesh instanceof InstancedMesh || mesh instanceof SkinnedMesh)
            return;
        const source = mesh.geometry;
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
        if (mesh.geometry === displayed) mesh.geometry = part.source;
        parts.delete(mesh);
    }

    function detach(object: Object3D) {
        object.removeEventListener('childadded', onAdd);
        object.removeEventListener('childremoved', onRemove);
        if (object instanceof Mesh) {
            dormant.delete(object);
            const part = parts.get(object);
            if (part) release(object, part);
        }
        for (const child of object.children) detach(child);
    }

    function onAdd({ child }: { child: Object3D }) {
        attach(child);
    }
    function onRemove({ child }: { child: Object3D }) {
        detach(child);
    }

    function measure(
        mesh: Mesh,
        part: TrackedPart,
        frame: CameraFrame,
        detailScale: number,
    ) {
        const sphere = part.source.boundingSphere;
        if (!sphere || !isVisible(mesh)) return;
        mesh.updateWorldMatrix(true, false);
        bounds.center.copy(sphere.center).applyMatrix4(mesh.matrixWorld);
        bounds.radius = mesh.matrixWorld.getMaxScaleOnAxis() * part.radius;
        if (!frame.frustum.intersectsSphere(bounds)) return;
        const pixels = projectedModelDiameter(
            frame,
            bounds.center,
            bounds.radius,
        );
        part.target = selectModelLod(pixels, detailScale, part.target);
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
        detailScale: number,
        debugMaterials?: ModelLodDebugMaterials,
    ) {
        for (const [mesh, previous] of dormant) {
            if (mesh.geometry !== previous) trackPart(mesh);
        }
        timeSinceMeasure += delta;
        // Actors can move or change scale while the camera stands still.
        const shouldMeasure =
            dirty ||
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
            if (part.fade && mesh.material !== part.fade.outgoing) {
                part.fade.finish();
                part.fade = undefined;
            }
            if (!part.fade && !supportsFade(mesh.material)) {
                mesh.geometry = part.source;
                part.level = 0;
                part.target = 0;
                continue;
            }
            if (shouldMeasure || dirty) measure(mesh, part, frame, detailScale);
            const levels = part.levels;
            if (!levels) continue;
            if (part.fade) {
                const { progress, target } = part.fade;
                const reverse = levels[part.target] === displayed;
                progress.value +=
                    (reverse ? -delta : delta) / modelLodFadeSeconds;
                if (progress.value <= 0 || progress.value >= 1) {
                    if (progress.value >= 1) {
                        part.level = target;
                        mesh.geometry = levels[target];
                    }
                    part.fade.finish();
                    part.fade = undefined;
                }
            }
            if (!part.fade && levels[part.target] !== mesh.geometry) {
                if (readReducedMotion()) {
                    part.level = part.target;
                    mesh.geometry = levels[part.target];
                } else {
                    part.fade = startFade(
                        mesh,
                        levels[part.target],
                        part.target,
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
                    ? attachDebugWireframes(mesh, materials, part.fade)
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
