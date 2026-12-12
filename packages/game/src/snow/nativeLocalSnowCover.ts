import { Vector4 } from 'three';
import {
    Break,
    Fn,
    float,
    If,
    Loop,
    uniform,
    uniformArray,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, type Node } from 'three/webgpu';
import {
    type LocalSnowCoverUniforms,
    localSnowCoverStyle,
} from './localSnowCover';

const areaShape = wgslFn(`
fn grediceLocalSnowShape(p: vec2f, area: vec4f) -> f32 {
    let distance = length(max(abs(p - area.xy) - area.zw, vec2f(0)));
    if (distance < ${localSnowCoverStyle.thinTiles.toFixed(1)}) {
        return mix(1.0, ${localSnowCoverStyle.dustingAmount}, distance / ${localSnowCoverStyle.thinTiles.toFixed(1)});
    }
    let fade = (distance - ${localSnowCoverStyle.thinTiles.toFixed(1)}) / ${(localSnowCoverStyle.fadeTiles - localSnowCoverStyle.thinTiles).toFixed(1)};
    return ${localSnowCoverStyle.dustingAmount} * clamp(1.0 - fade, 0.0, 1.0);
}`);

function createLocalSnowCoverNode(values: LocalSnowCoverUniforms) {
    const count = values.uGrediceLocalSnowAreaCount;
    const capacity = values.uGrediceLocalSnowAmounts.value.length;
    const rectangles = Array.from({ length: capacity }, () => new Vector4());
    const area = uniformArray(rectangles, 'vec4');
    const amount = uniformArray(
        Array.from({ length: capacity }, () => 0),
        'float',
    );
    const active = uniform(0, 'int').onRenderUpdate(() => count.value);
    area.onRenderUpdate(() => {
        const source = values.uGrediceLocalSnowAreas.value;
        for (let index = 0; index < count.value; index++) {
            rectangles[index]?.fromArray(source, index * 4);
        }
        return area.value;
    });
    amount.onRenderUpdate(() => {
        for (let index = 0; index < count.value; index++) {
            amount.array[index] =
                values.uGrediceLocalSnowAmounts.value[index] ?? 0;
        }
        return amount.value;
    });
    return Fn(([position]: [Node<'vec2'>]) => {
        const coverage = float(0).toVar();
        Loop(capacity, ({ i }) => {
            If(i.greaterThanEqual(active), () => {
                Break();
            });
            const shape = new ConvertNode<'float'>(
                areaShape({ p: position, area: area.element(i) }),
                'float',
            );
            coverage.assign(
                coverage.max(
                    shape.mul(
                        new ConvertNode<'float'>(amount.element(i), 'float'),
                    ),
                ),
            );
        });
        return coverage;
    });
}

const rootCover = new WeakMap<
    LocalSnowCoverUniforms,
    ReturnType<typeof createLocalSnowCoverNode>
>();

export function getNativeLocalSnowCover(values: LocalSnowCoverUniforms) {
    let cover = rootCover.get(values);
    if (!cover) {
        cover = createLocalSnowCoverNode(values);
        rootCover.set(values, cover);
    }
    return cover;
}
