import { DoubleSide, type Vector3, type Vector4 } from 'three';
import {
    attribute,
    mix,
    normalViewGeometry,
    positionGeometry,
    uniform,
    varying,
    vec3,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshLambertNodeMaterial } from 'three/webgpu';

// Wind vector, growth above snow, scene seconds. Both renderers use the
// same packed roots and colour ramps. Only the tips move with the gust.
const nativePosition = wgslFn(`
fn meadowPosition(p:vec3f, root:vec4f, detail:vec4f, weather:vec4f) -> vec3f {
    let dir = detail.xy*2.0-1.0;
    let rot = mat2x2f(dir,vec2f(-dir.y,dir.x));
    let growth = root.w * min(weather.z,detail.w);
    let tip = max(p.y,0.0)*5.2;
    let phase = dot(root.xz,vec2f(2.6,1.5))-weather.w*1.9;
    let gust = sin(phase)+0.48*sin(phase*1.37+root.z*1.25+detail.x*1.6);
    let lean = vec2f(0.87,0.41+0.28*sin(root.x*3.0+root.z*2.0))*(0.050+0.034*detail.x);
    let shift = (lean+weather.xy*0.042*gust)*tip*tip*growth*1.54;
    let spread = rot*p.xz*(0.86+root.w*0.14)*min(1.0,growth*3.0)+shift;
    return root.xyz+vec3f(spread.x,p.y*growth,spread.y);
}`);

export function createNativeMeadow(weather: Vector4, tint: Vector3) {
    const material = new MeshLambertNodeMaterial({
        side: DoubleSide,
        name: 'Meadow',
    });
    const detail = attribute('meadowDetail', 'vec4');
    material.positionNode = new ConvertNode<'vec3'>(
        nativePosition({
            p: positionGeometry,
            root: attribute('meadowRoot', 'vec4'),
            detail,
            weather: uniform(weather),
        }),
        'vec3',
    );
    material.colorNode = varying(
        attribute('color', 'vec3')
            .mul(mix(vec3(0.6, 0.82, 1.12), vec3(1.28, 1.105, 0.99), detail.z))
            .mul(uniform(tint)),
    );
    // Shade the back of a blade like its front, never like a downward face.
    material.normalNode = normalViewGeometry;
    return material;
}
