import { DoubleSide, MeshLambertMaterial, Vector3, Vector4 } from 'three';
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

export function createMeadowMaterial(native: boolean) {
    const weather = new Vector4(0, 0, 1, 0);
    const tint = new Vector3(1, 1, 1);
    if (native) {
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
                .mul(
                    mix(
                        vec3(0.6, 0.82, 1.12),
                        vec3(1.28, 1.105, 0.99),
                        detail.z,
                    ),
                )
                .mul(uniform(tint)),
        );
        // Shade the back of a blade like its front, never like a downward face.
        material.normalNode = normalViewGeometry;
        return { material, weather, tint };
    }
    const material = new MeshLambertMaterial({
        side: DoubleSide,
        vertexColors: true,
        name: 'Meadow',
    });
    material.customProgramCacheKey = () => 'garden-meadow-v1';
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uMeadowWeather = { value: weather };
        shader.uniforms.uMeadowTint = { value: tint };
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
            attribute vec4 meadowRoot;
            attribute vec4 meadowDetail;
            uniform vec4 uMeadowWeather;
            uniform vec3 uMeadowTint;`,
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
            vec2 dir=meadowDetail.xy*2.-1.;
            mat2 rot=mat2(dir.x,dir.y,-dir.y,dir.x);
            float growth=meadowRoot.w*min(uMeadowWeather.z,meadowDetail.w);
            float tip=max(position.y,0.)*5.2;
            float phase=dot(meadowRoot.xz,vec2(2.6,1.5))-uMeadowWeather.w*1.9;
            float gust=sin(phase)+0.48*sin(phase*1.37+meadowRoot.z*1.25+meadowDetail.x*1.6);
            vec2 lean=vec2(.87,.41+.28*sin(meadowRoot.x*3.+meadowRoot.z*2.))*(.050+.034*meadowDetail.x);
            transformed.xz=rot*position.xz*(.86+meadowRoot.w*.14)*min(1.,growth*3.);
            transformed.xz+=(lean+uMeadowWeather.xy*.042*gust)*tip*tip*growth*1.54;
            transformed.y*=growth;
            transformed+=meadowRoot.xyz;
            vColor.rgb*=uMeadowTint*mix(vec3(.60,.82,1.12),vec3(1.28,1.105,.99),meadowDetail.z);`,
            );
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <normal_fragment_begin>',
            `#include <normal_fragment_begin>
            normal*=faceDirection;`,
        );
    };
    return { material, weather, tint };
}
