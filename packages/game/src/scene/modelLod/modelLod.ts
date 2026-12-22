import {
    Box3,
    type BufferGeometry,
    type Camera,
    Mesh,
    type Object3D,
    OrthographicCamera,
    Vector3,
} from 'three';
import type { CameraFrame } from '../../spatial/cameraFrame';

import type { GameState } from '../../useGameState';
import type { ModelLodTopology } from '../modelLodTopology';
import type { ModelLodProfile } from './modelLodProfiles';

export function deferBedFocusModelLod(
    state: Pick<
        GameState,
        'view' | 'closeupBlock' | 'closeupCameraActive' | 'closeupCameraSettled'
    >,
) {
    return (
        state.view === 'closeup' &&
        state.closeupBlock?.name === 'Raised_Bed' &&
        state.closeupCameraActive &&
        !state.closeupCameraSettled
    );
}

export type ModelLodLevel = 0 | 1 | 2;

// At 120 CSS pixels per tile, the 0.85-tile crown is just over 100 px
// across. Close-ups and perspective views retain the authored detail.
export function usesCrownOverview(camera: Camera) {
    return camera instanceof OrthographicCamera && camera.zoom <= 120;
}

const nearPixels = 200;
const mediumPixels = 80;
const hysteresis = 0.12;
/**
 * The widest the medium and far tiers are drawn, in CSS pixels at a detail
 * scale of 1, including the margin that keeps a tier through small reversals.
 */
export const modelLodTierWidestPixels = {
    medium: nearPixels * (1 + hysteresis),
    far: mediumPixels * (1 + hysteresis),
} as const;
const crowns = new WeakSet<BufferGeometry>();

// Leaf clusters cover one tile. On a phone the overview can keep their
// folded silhouettes through a small pinch, even at High. Use CSS pixels
// for this boundary only. Close-ups and perspective retain their full detail.
export function modelOverviewThreshold(
    source: BufferGeometry,
    frame: CameraFrame,
    detailScale: number,
) {
    if (!crowns.has(source) || !frame.zoom) return mediumPixels;
    const shortEdge = Math.min(frame.viewport.width, frame.viewport.height);
    return shortEdge > 0 && shortEdge <= 640
        ? Math.max(mediumPixels, 128 * detailScale)
        : mediumPixels;
}

export function selectModelLod(
    pixelDiameter: number,
    detailScale: number,
    current?: ModelLodLevel,
    overviewThreshold = mediumPixels,
): ModelLodLevel {
    const pixels = pixelDiameter * detailScale;
    const near =
        current === undefined
            ? nearPixels
            : nearPixels * (current === 0 ? 1 - hysteresis : 1 + hysteresis);
    const medium =
        current === undefined
            ? overviewThreshold
            : overviewThreshold *
              (current === 2 ? 1 + hysteresis : 1 - hysteresis);
    if (pixels >= near) return 0;
    return pixels >= medium ? 1 : 2;
}

/** Vertical projection in CSS pixels. Orthographic depth has no effect on apparent size. */
export function projectedModelDiameter(
    frame: CameraFrame,
    center: Vector3,
    worldRadius: number,
) {
    const projection = frame.projection.elements;
    const numerator =
        worldRadius * frame.viewport.height * Math.abs(projection[5]);
    if (frame.viewport.height <= 0 || !Number.isFinite(numerator))
        return Infinity;
    if (projection[15] === 1) return numerator;
    const view = frame.view.elements;
    const depth = -(
        view[2] * center.x +
        view[6] * center.y +
        view[10] * center.z +
        view[14]
    );
    // Inside the model's bounding sphere, keep its close-up geometry.
    return depth <= worldRadius ? Infinity : numerator / depth;
}

export type ModelDetailScales = {
    configured: number;
    adaptive: number;
};

// LOD still follows projected size. For these models a transient drop in
// render resolution must not also change their silhouette. Only the policy
// is shared with the geometry. The actual scale belongs to each scene.
const stableDetailModels = new WeakSet<BufferGeometry>();

export function keepConfiguredModelScale(geometry: BufferGeometry) {
    stableDetailModels.add(geometry);
}

export function modelDetailScaleFor(
    geometry: BufferGeometry,
    scales: ModelDetailScales | number,
) {
    if (typeof scales === 'number') return scales;
    return stableDetailModels.has(geometry)
        ? scales.configured
        : scales.adaptive;
}

const sourceRadii = new WeakMap<BufferGeometry, number>();
const sourceProfiles = new WeakMap<BufferGeometry, ModelLodProfile>();
const registeredModels = new WeakSet<Object3D>();
const authoredOnly = new WeakSet<BufferGeometry>();
const proceduralTopologies = new WeakMap<
    BufferGeometry,
    () => ModelLodTopology
>();

/** Procedural models can supply their own index reductions and projection radius. */
export function registerProceduralModelLod(
    source: BufferGeometry,
    radius: number,
    topology: () => ModelLodTopology,
    kind: 'crown' | 'default' = 'default',
) {
    if (kind === 'crown') crowns.add(source);
    sourceRadii.set(source, radius);
    proceduralTopologies.set(source, topology);
}

export function getProceduralModelLod(source: BufferGeometry) {
    return proceduralTopologies.get(source);
}

/**
 * All parts of one authored model share its size, even if they are mounted
 * as individual meshes. A profile sets the model's own screen-space budget.
 */
export function registerModelLodSource(
    root: Object3D,
    profile?: ModelLodProfile,
) {
    if (registeredModels.has(root)) return;
    registeredModels.add(root);
    const bounds = new Box3().setFromObject(root);
    const radius = bounds.getSize(new Vector3()).length() / 2;
    if (!Number.isFinite(radius) || radius <= 0) return;
    root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        if (profile) sourceProfiles.set(node.geometry, profile);
        if (
            profile?.authoredParts?.some((part) =>
                node.name.includes(`_${part}`),
            )
        )
            authoredOnly.add(node.geometry);
        const scale = node.matrixWorld.getMaxScaleOnAxis();
        if (scale > 0) {
            const previous = sourceRadii.get(node.geometry) ?? 0;
            sourceRadii.set(node.geometry, Math.max(previous, radius / scale));
        }
    });
}

/**
 * Keeps every mesh of a model at its authored geometry at any distance.
 * For models whose small details share one primitive with the surface under
 * them: the hedgehog's rig has one material, so its eyes, glints and nose are
 * vertex colours inside the head primitive, and simplification sinks them
 * under the head.
 */
export function keepAuthoredModelDetail(root: Object3D) {
    root.traverse((node) => {
        if (node instanceof Mesh) authoredOnly.add(node.geometry);
    });
}

/** No radius means no cheaper tiers: the LOD group and instanced LOD both skip the geometry. */
export function getModelLodRadius(geometry: BufferGeometry) {
    return authoredOnly.has(geometry) ? undefined : sourceRadii.get(geometry);
}

export function getModelLodProfile(geometry: BufferGeometry) {
    return sourceProfiles.get(geometry);
}

/** A derived primitive retains its model's size in the derived geometry's coordinate space, and its profile. */
export function inheritModelLodRadius(
    derived: BufferGeometry,
    source: BufferGeometry,
    bakedScale = 1,
) {
    const profile = sourceProfiles.get(source);
    if (profile) sourceProfiles.set(derived, profile);
    const radius = getModelLodRadius(source);
    if (radius)
        sourceRadii.set(
            derived,
            Math.max(sourceRadii.get(derived) ?? 0, radius * bakedScale),
        );
}
