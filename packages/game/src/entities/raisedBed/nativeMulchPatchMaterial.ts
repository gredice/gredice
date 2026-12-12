import { attribute, materialColor, positionGeometry, wgslFn } from 'three/tsl';
import { ConvertNode, MeshStandardNodeMaterial } from 'three/webgpu';

// Signed distances point into the tile. The four edge flags run +X, -Z,
// -X, +Z, while the corner flags run (+X,-Z), (+X,+Z), (-X,-Z), (-X,+Z).
const mulchShade = wgslFn(`
fn grediceMulchShade(p: vec3f, edge: f32, bounds: vec4f, exposed: vec4f, corners: vec4f) -> f32 {
    let radius = 0.11;
    let innerWidth = 0.055;
    let d = vec4f(bounds.y - p.x, p.z - bounds.z, p.x - bounds.x, bounds.w - p.z);
    let edges = select(vec4f(1000), abs(d), exposed > vec4f(0.5));
    let straight = min(min(edges.x, edges.y), min(edges.z, edges.w));
    let nearEdge = d < vec4f(radius + innerWidth);
    var inner = 1000.0;
    if (corners.x > 0.5 && nearEdge.x && nearEdge.y) { inner = min(inner, abs(length(d.xy) - radius)); }
    if (corners.y > 0.5 && nearEdge.x && nearEdge.w) { inner = min(inner, abs(length(d.xw) - radius)); }
    if (corners.z > 0.5 && nearEdge.z && nearEdge.y) { inner = min(inner, abs(length(d.zy) - radius)); }
    if (corners.w > 0.5 && nearEdge.z && nearEdge.w) { inner = min(inner, abs(length(d.zw) - radius)); }
    let band = 1.0 - min(smoothstep(0.0, 0.14, straight), smoothstep(0.0, innerWidth, inner));
    return mix(1.0, 0.9, max(edge, band * 0.82));
}`);

export function createNativeMulchPatchMaterial(bakedTileSpace: boolean) {
    const material = new MeshStandardNodeMaterial();
    const shade = new ConvertNode<'float'>(
        mulchShade({
            p: bakedTileSpace
                ? attribute('mulchTilePosition', 'vec3')
                : positionGeometry,
            edge: attribute('mulchEdge', 'float'),
            bounds: attribute('mulchBounds', 'vec4'),
            exposed: attribute('mulchExposedEdges', 'vec4'),
            corners: attribute('mulchInnerCorners', 'vec4'),
        }),
        'float',
    );
    // Standard lighting multiplies this by the bed and piece vertex colours.
    material.colorNode = materialColor.rgb.mul(shade);
    return material;
}
