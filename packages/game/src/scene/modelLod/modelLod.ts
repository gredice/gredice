import { Box3, type BufferGeometry, Mesh, type Object3D, Vector3 } from 'three';
import type { CameraFrame } from '../../spatial/cameraFrame';

export type ModelLodLevel = 0 | 1 | 2;

const nearPixels = 200;
const mediumPixels = 80;
const hysteresis = 0.12;

export function selectModelLod(
    pixelDiameter: number,
    detailScale: number,
    current?: ModelLodLevel,
): ModelLodLevel {
    const pixels = pixelDiameter * detailScale;
    const near =
        current === undefined
            ? nearPixels
            : nearPixels * (current === 0 ? 1 - hysteresis : 1 + hysteresis);
    const medium =
        current === undefined
            ? mediumPixels
            : mediumPixels * (current === 2 ? 1 + hysteresis : 1 - hysteresis);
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

const sourceRadii = new WeakMap<BufferGeometry, number>();
const registeredModels = new WeakSet<Object3D>();

/** All parts of one authored model share its size, even if they are mounted as individual meshes. */
export function registerModelLodSource(root: Object3D) {
    if (registeredModels.has(root)) return;
    registeredModels.add(root);
    const bounds = new Box3().setFromObject(root);
    const radius = bounds.getSize(new Vector3()).length() / 2;
    if (!Number.isFinite(radius) || radius <= 0) return;
    root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const scale = node.matrixWorld.getMaxScaleOnAxis();
        if (scale > 0) {
            const previous = sourceRadii.get(node.geometry) ?? 0;
            sourceRadii.set(node.geometry, Math.max(previous, radius / scale));
        }
    });
}

export function getModelLodRadius(geometry: BufferGeometry) {
    return sourceRadii.get(geometry);
}

/** A derived primitive retains its model's size in the derived geometry's coordinate space. */
export function inheritModelLodRadius(
    derived: BufferGeometry,
    source: BufferGeometry,
    bakedScale = 1,
) {
    const radius = getModelLodRadius(source);
    if (radius)
        sourceRadii.set(
            derived,
            Math.max(sourceRadii.get(derived) ?? 0, radius * bakedScale),
        );
}
