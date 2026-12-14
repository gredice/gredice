import { Matrix3, Matrix4, Vector3 } from 'three';
import type { AutumnLeafSurface } from './autumnLeafSurfaces';

const up = new Vector3(0, 1, 0);

/** Matrix input follows the live rendered part. Neither block placement nor
 * node/root transforms are reapplied by the leaf renderer.
 */
export function createAutumnPartLeafInstanceMatrix(
    batchRootWorld: Matrix4,
    renderedPartWorld: Matrix4,
    surface: AutumnLeafSurface,
) {
    const normal = up
        .clone()
        .applyMatrix3(new Matrix3().getNormalMatrix(renderedPartWorld))
        .normalize();
    if (!normal.toArray().every(Number.isFinite) || normal.y <= 0.2)
        return null;
    const [x, y, z] = surface.position;
    // Scale affects where the anchor sits on the model, but leaves keep
    // their world size even on scaled parts such as the bench slats.
    const anchor = new Vector3(x, y + 0.006, z).applyMatrix4(renderedPartWorld);
    const leafWorld = new Matrix4()
        .extractRotation(renderedPartWorld)
        .setPosition(anchor);
    const matrix = new Matrix4()
        .copy(batchRootWorld)
        .invert()
        .multiply(leafWorld);
    return matrix.elements.every(Number.isFinite) ? matrix : null;
}
