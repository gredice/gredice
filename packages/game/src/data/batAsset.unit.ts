import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import {
    gameAssetModels,
    lazyGameAssetNames,
} from './gameAssetModels.generated';

type JsonRecord = Record<string, unknown>;

const modelPath = fileURLToPath(
    new URL(
        '../../../../apps/garden/public/assets/models/Bat.glb',
        import.meta.url,
    ),
);
const manifestPath = fileURLToPath(
    new URL('../../../../assets/game-assets.json', import.meta.url),
);

const sides = ['L', 'R'] as const;
// Membrane thickness in model units (assets/scripts/party_animals/bat.py).
const membraneThickness = 0.13;
// The bone caps are 0.066 round, so a bone that ends on a joint has a
// vertex within this distance of the pivot.
const jointReach = 0.075;

const accessorWidths = new Map([
    ['SCALAR', 1],
    ['VEC3', 3],
    ['VEC4', 4],
]);
// glTF component types: unsigned byte, unsigned short, unsigned int, float.
const componentSizes = new Map([
    [5121, 1],
    [5123, 2],
    [5125, 4],
    [5126, 4],
]);

function isRecord(value: unknown): value is JsonRecord {
    return typeof value === 'object' && value !== null;
}

function records(value: unknown, label: string) {
    assert.ok(Array.isArray(value), `${label} must be an array`);
    return value.map((item, index) => {
        assert.ok(isRecord(item), `${label}[${index}] must be an object`);
        return item;
    });
}

function numeric(value: unknown, label: string) {
    assert.ok(typeof value === 'number', `${label} must be numeric`);
    return value;
}

function numbers(value: unknown, label: string, length: number) {
    assert.ok(Array.isArray(value), `${label} must be an array`);
    assert.equal(value.length, length, `${label} must have ${length} items`);
    return value.map((item, index) => numeric(item, `${label}[${index}]`));
}

function readBatDocument() {
    const model = readFileSync(modelPath);
    assert.equal(model.subarray(0, 4).toString('utf8'), 'glTF');
    const jsonLength = model.readUInt32LE(12);
    const document: unknown = JSON.parse(
        model.subarray(20, 20 + jsonLength).toString('utf8'),
    );
    assert.ok(isRecord(document));
    return document;
}

function readBatModel() {
    const model = readFileSync(modelPath);
    const document = readBatDocument();
    const jsonLength = model.readUInt32LE(12);
    const binaryStart = 20 + jsonLength + 8;
    const binary = model.subarray(
        binaryStart,
        binaryStart + model.readUInt32LE(20 + jsonLength),
    );
    const nodes = records(document.nodes, 'nodes');
    const meshes = records(document.meshes, 'meshes');
    const accessors = records(document.accessors, 'accessors');
    const bufferViews = records(document.bufferViews, 'bufferViews');
    const animations = records(document.animations, 'animations');
    const parents = new Map<number, number>();
    for (const [parentIndex, node] of nodes.entries()) {
        if (!Array.isArray(node.children)) continue;
        for (const child of node.children) {
            parents.set(numeric(child, 'child'), parentIndex);
        }
    }

    function nodeIndex(name: string) {
        const index = nodes.findIndex((node) => node.name === name);
        assert.ok(index >= 0, `Missing node ${name}`);
        return index;
    }

    function accessorValues(index: number) {
        const accessor = accessors[index];
        assert.ok(accessor, `Missing accessor ${index}`);
        const width = accessorWidths.get(String(accessor.type));
        assert.ok(width, `Unsupported accessor type ${accessor.type}`);
        const view = bufferViews[numeric(accessor.bufferView, 'bufferView')];
        assert.ok(view);
        const size = componentSizes.get(
            numeric(accessor.componentType, 'componentType'),
        );
        assert.ok(size, 'Unsupported component type');
        const start =
            numeric(view.byteOffset ?? 0, 'byteOffset') +
            numeric(accessor.byteOffset ?? 0, 'byteOffset');
        const stride = numeric(view.byteStride ?? size * width, 'byteStride');
        const values: number[] = [];
        for (let item = 0; item < numeric(accessor.count, 'count'); item++) {
            for (let channel = 0; channel < width; channel++) {
                const offset = start + item * stride + channel * size;
                values.push(
                    accessor.componentType === 5126
                        ? binary.readFloatLE(offset)
                        : size === 4
                          ? binary.readUInt32LE(offset)
                          : size === 2
                            ? binary.readUInt16LE(offset)
                            : binary.readUInt8(offset),
                );
            }
        }
        return values;
    }

    /** Vertices of a mesh node in its own space. */
    function vertices(index: number) {
        const node = nodes[index];
        assert.ok(node && typeof node.mesh === 'number');
        const mesh = meshes[node.mesh];
        assert.ok(mesh);
        const out: Vector3[] = [];
        for (const primitive of records(mesh.primitives, 'primitives')) {
            assert.ok(isRecord(primitive.attributes));
            const values = accessorValues(
                numeric(primitive.attributes.POSITION, 'POSITION'),
            );
            for (let i = 0; i < values.length; i += 3) {
                out.push(new Vector3(values[i], values[i + 1], values[i + 2]));
            }
        }
        return out;
    }

    function restLocal(index: number) {
        const node = nodes[index];
        assert.ok(node);
        const t = numbers(node.translation ?? [0, 0, 0], 'translation', 3);
        const r = numbers(node.rotation ?? [0, 0, 0, 1], 'rotation', 4);
        const s = numbers(node.scale ?? [1, 1, 1], 'scale', 3);
        return {
            position: new Vector3(t[0], t[1], t[2]),
            quaternion: new Quaternion(r[0], r[1], r[2], r[3]),
            scale: new Vector3(s[0], s[1], s[2]),
        };
    }

    /** A clip's sampled channels: each node's local transform at a time. */
    function clip(name: string) {
        const animation = animations.find((item) => item.name === name);
        assert.ok(animation, `Missing clip ${name}`);
        const samplers = records(animation.samplers, 'samplers');
        const channels = records(animation.channels, 'channels').map(
            (channel) => {
                assert.ok(isRecord(channel.target));
                const sampler = samplers[numeric(channel.sampler, 'sampler')];
                assert.ok(sampler);
                assert.equal(sampler.interpolation, 'LINEAR');
                return {
                    node: numeric(channel.target.node, 'node'),
                    path: String(channel.target.path),
                    times: accessorValues(numeric(sampler.input, 'input')),
                    values: accessorValues(numeric(sampler.output, 'output')),
                };
            },
        );
        const times = [
            ...new Set(channels.flatMap((channel) => channel.times)),
        ].sort((a, b) => a - b);
        function pose(time: number) {
            const locals = new Map<number, ReturnType<typeof restLocal>>();
            for (const channel of channels) {
                const local =
                    locals.get(channel.node) ?? restLocal(channel.node);
                locals.set(channel.node, local);
                const last = channel.times.length - 1;
                let next = channel.times.findIndex((t) => t >= time);
                if (next < 0) next = last;
                const previous = Math.max(0, next - 1);
                const span = channel.times[next] - channel.times[previous];
                const mix =
                    span > 0
                        ? Math.min(
                              1,
                              Math.max(
                                  0,
                                  (time - channel.times[previous]) / span,
                              ),
                          )
                        : 0;
                const value = (key: number, item: number) =>
                    channel.values[
                        key * (channel.path === 'rotation' ? 4 : 3) + item
                    ] ?? Number.NaN;
                if (channel.path === 'rotation') {
                    const at = (key: number) =>
                        new Quaternion(
                            value(key, 0),
                            value(key, 1),
                            value(key, 2),
                            value(key, 3),
                        );
                    local.quaternion.slerpQuaternions(
                        at(previous),
                        at(next),
                        mix,
                    );
                } else {
                    const at = (key: number) =>
                        new Vector3(
                            value(key, 0),
                            value(key, 1),
                            value(key, 2),
                        );
                    const mixed = at(previous).lerp(at(next), mix);
                    if (channel.path === 'translation') {
                        local.position.copy(mixed);
                    } else {
                        local.scale.copy(mixed);
                    }
                }
            }
            return locals;
        }
        return {
            nodes: new Set(channels.map((channel) => channel.node)),
            pose,
            times,
        };
    }

    /** World matrices of every node, at rest or in a clip pose. */
    function world(pose = new Map<number, ReturnType<typeof restLocal>>()) {
        const matrices = new Map<number, Matrix4>();
        const matrix = (index: number): Matrix4 => {
            const existing = matrices.get(index);
            if (existing) return existing;
            const local = pose.get(index) ?? restLocal(index);
            const own = new Matrix4().compose(
                local.position,
                local.quaternion,
                local.scale,
            );
            const parent = parents.get(index);
            const result =
                parent === undefined
                    ? own
                    : matrix(parent).clone().multiply(own);
            matrices.set(index, result);
            return result;
        };
        return matrix;
    }

    return {
        clip,
        nodeIndex,
        parentName: (name: string) => {
            const parent = parents.get(nodeIndex(name));
            return parent === undefined ? undefined : nodes[parent]?.name;
        },
        vertices,
        world,
    };
}

type BatModel = ReturnType<typeof readBatModel>;
type WorldMatrix = ReturnType<BatModel['world']>;

function pivotPosition(model: BatModel, world: WorldMatrix, name: string) {
    return new Vector3().setFromMatrixPosition(world(model.nodeIndex(name)));
}

/** A mesh node's vertices in another node's space. */
function verticesIn(
    model: BatModel,
    world: WorldMatrix,
    mesh: string,
    space?: string,
) {
    const toSpace =
        space === undefined
            ? new Matrix4()
            : world(model.nodeIndex(space)).clone().invert();
    const matrix = toSpace.multiply(world(model.nodeIndex(mesh)));
    return model
        .vertices(model.nodeIndex(mesh))
        .map((vertex) => vertex.clone().applyMatrix4(matrix));
}

function nearest(points: Vector3[], target: Vector3) {
    return Math.min(...points.map((point) => point.distanceTo(target)));
}

/** The convex outline of points seen from above (x, z), counter-clockwise. */
function outline(points: Vector3[]) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
    const turn = (o: Vector3, a: Vector3, b: Vector3) =>
        (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
    const half = (list: Vector3[]) => {
        const out: Vector3[] = [];
        for (const point of list) {
            while (out.length >= 2) {
                const last = out[out.length - 1];
                const before = out[out.length - 2];
                if (!last || !before || turn(before, last, point) > 0) break;
                out.pop();
            }
            out.push(point);
        }
        return out.slice(0, -1);
    };
    const hull = [...half(sorted), ...half([...sorted].reverse())];
    return (point: Vector3) =>
        hull.every((corner, index) => {
            const next = hull[(index + 1) % hull.length];
            return next !== undefined && turn(corner, next, point) >= 0;
        });
}

/**
 * One seam of a wing: the outer panel turns on `outerPivot`, the inner one
 * on `innerPivot`, whose space carries the seam line. The lip is the part
 * of the outer panel that lies on the inner one at rest (inside its outline
 * seen from above, away from the joint), and the seam line runs along the
 * lip. `outboard(point)` is the signed distance of a point (in the inner
 * pivot's space) across the seam line, away from the inner panel, and
 * `edge` how far across it the inner panel reaches.
 */
function seam(
    model: BatModel,
    side: (typeof sides)[number],
    joint: 'Elbow' | 'Hand',
) {
    const rest = model.world();
    const innerPivot =
        joint === 'Elbow'
            ? `Bat_WingRootPivot_${side}`
            : `Bat_WingElbowPivot_${side}`;
    const outerPivot = `Bat_Wing${joint}Pivot_${side}`;
    const innerPanel =
        joint === 'Elbow'
            ? `Bat_InnerMembrane_${side}`
            : `Bat_OuterMembrane_${side}`;
    const outerPanel =
        joint === 'Elbow'
            ? `Bat_OuterMembrane_${side}`
            : `Bat_HandMembrane_${side}`;
    const jointPoint = new Vector3().setFromMatrixPosition(
        rest(model.nodeIndex(innerPivot))
            .clone()
            .invert()
            .multiply(rest(model.nodeIndex(outerPivot))),
    );
    const inner = verticesIn(model, rest, innerPanel, innerPivot);
    const onInner = outline(inner);
    const lip = verticesIn(model, rest, outerPanel, innerPivot)
        .map((point, index) => ({ index, point }))
        .filter(
            ({ point }) => point.distanceTo(jointPoint) > 0.1 && onInner(point),
        );
    // The seam line: the lip's long axis, through its centre.
    const centre = lip
        .reduce((sum, { point }) => sum.add(point), new Vector3())
        .divideScalar(Math.max(1, lip.length))
        .setY(0);
    let xx = 0;
    let xz = 0;
    let zz = 0;
    for (const { point } of lip) {
        const dx = point.x - centre.x;
        const dz = point.z - centre.z;
        xx += dx * dx;
        xz += dx * dz;
        zz += dz * dz;
    }
    const angle = Math.atan2(2 * xz, xx - zz) / 2;
    const normal = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const innerCentre = inner
        .reduce((sum, point) => sum.add(point), new Vector3())
        .divideScalar(inner.length)
        .setY(0);
    if (normal.dot(innerCentre.sub(centre)) > 0) normal.negate();
    const outboard = (point: Vector3) =>
        normal.dot(point.clone().setY(0).sub(centre));
    const edge = Math.max(...inner.map(outboard));
    return { edge, innerPivot, lip, outboard, outerPanel };
}

describe('Bat game asset', () => {
    it('contains the authored anatomy, materials, and behavior clips', () => {
        const document = readBatDocument();
        const nodeNames = new Set(
            records(document.nodes, 'nodes').map((node) => node.name),
        );
        const materialNames = new Set(
            records(document.materials, 'materials').map(
                (material) => material.name,
            ),
        );
        const animationNames = records(document.animations, 'animations').map(
            (animation) => animation.name,
        );

        for (const name of [
            'Bat_Root',
            'Bat_Body',
            'Bat_Head',
            'Bat_Ear_L',
            'Bat_Ear_R',
            'Bat_UpperArm_L',
            'Bat_UpperArm_R',
            'Bat_Forearm_L',
            'Bat_Forearm_R',
            'Bat_HandMembrane_L',
            'Bat_HandMembrane_R',
            'Bat_TailMembrane',
        ]) {
            assert.ok(nodeNames.has(name), `Missing ${name}`);
        }
        assert.ok(materialNames.has('Material.Bat.WingMembrane'));
        assert.ok(materialNames.has('Material.Bat.WarmBrown'));
        assert.deepEqual(animationNames, [
            'Bat_Flap',
            'Bat_Glide',
            'Bat_Roost',
        ]);
    });

    it('puts the elbow and hand pivots on the elbow and the wrist', () => {
        const model = readBatModel();
        const rest = model.world();
        for (const side of sides) {
            const root = pivotPosition(
                model,
                rest,
                `Bat_WingRootPivot_${side}`,
            );
            const elbow = pivotPosition(
                model,
                rest,
                `Bat_WingElbowPivot_${side}`,
            );
            const wrist = pivotPosition(
                model,
                rest,
                `Bat_WingHandPivot_${side}`,
            );
            // Each segment's panel and bones turn on that segment's pivot.
            for (const [part, pivot] of [
                ['InnerMembrane', 'WingRootPivot'],
                ['UpperArm', 'WingRootPivot'],
                ['OuterMembrane', 'WingElbowPivot'],
                ['Forearm', 'WingElbowPivot'],
                ['HandMembrane', 'WingHandPivot'],
                ['FingerFront', 'WingHandPivot'],
                ['FingerMid', 'WingHandPivot'],
                ['FingerBack', 'WingHandPivot'],
                ['ThumbClaw', 'WingHandPivot'],
            ]) {
                assert.equal(
                    model.parentName(`Bat_${part}_${side}`),
                    `Bat_${pivot}_${side}`,
                );
            }
            // The joints sit out along the leading edge, not at the
            // wing root at the model origin.
            assert.ok(elbow.distanceTo(root) > 0.5, `${side} elbow`);
            assert.ok(
                wrist.distanceTo(root) > elbow.distanceTo(root) + 0.3,
                `${side} wrist`,
            );
            // The upper arm ends and the forearm starts on the elbow pivot;
            // the forearm ends and every finger starts on the wrist pivot.
            for (const [part, pivot] of [
                ['UpperArm', elbow],
                ['Forearm', elbow],
                ['Forearm', wrist],
                ['FingerFront', wrist],
                ['FingerMid', wrist],
                ['FingerBack', wrist],
            ] as const) {
                const reach = nearest(
                    verticesIn(model, rest, `Bat_${part}_${side}`),
                    pivot,
                );
                assert.ok(
                    reach <= jointReach,
                    `${side} ${part} is ${reach.toFixed(3)} from its joint`,
                );
            }
            // The cream thumb knob is centred on the wrist.
            const knob = verticesIn(model, rest, `Bat_ThumbClaw_${side}`);
            const centre = knob
                .reduce((sum, point) => sum.add(point), new Vector3())
                .divideScalar(knob.length);
            assert.ok(centre.distanceTo(wrist) < 0.03, `${side} thumb knob`);
            // No part on a joint pivot is a hidden nub.
            for (const part of [
                'OuterMembrane',
                'Forearm',
                'HandMembrane',
                'FingerFront',
                'FingerMid',
                'FingerBack',
                'ThumbClaw',
            ]) {
                const size = new Box3()
                    .setFromPoints(
                        verticesIn(model, rest, `Bat_${part}_${side}`),
                    )
                    .getSize(new Vector3())
                    .length();
                assert.ok(size > 0.15, `${side} ${part} spans ${size}`);
            }
        }
    });

    it('folds the wing at the elbow and the wrist on the upstroke', () => {
        const model = readBatModel();
        const rest = model.world();
        const flap = model.clip('Bat_Flap');
        const glide = model.clip('Bat_Glide');
        for (const side of sides) {
            // Gliding leaves the joints at rest: the wing stays spread.
            assert.ok(
                !glide.nodes.has(model.nodeIndex(`Bat_WingElbowPivot_${side}`)),
            );
            assert.ok(
                !glide.nodes.has(model.nodeIndex(`Bat_WingHandPivot_${side}`)),
            );
            const span = (world: WorldMatrix) => {
                const root = pivotPosition(
                    model,
                    world,
                    `Bat_WingRootPivot_${side}`,
                );
                return Math.max(
                    ...verticesIn(model, world, `Bat_HandMembrane_${side}`).map(
                        (point) => point.distanceTo(root),
                    ),
                );
            };
            const spread = span(rest);
            const samples = flap.times.map((time) => {
                const world = model.world(flap.pose(time));
                const root = pivotPosition(
                    model,
                    world,
                    `Bat_WingRootPivot_${side}`,
                );
                const elbow = pivotPosition(
                    model,
                    world,
                    `Bat_WingElbowPivot_${side}`,
                );
                return { height: elbow.y - root.y, span: span(world) };
            });
            // The last sample repeats the first, so the stroke loops.
            const loop = samples.slice(0, -1);
            const strokes = loop.map((sample, index) => ({
                down:
                    sample.height <
                    (loop[(index + loop.length - 1) % loop.length]?.height ??
                        0),
                span: sample.span,
            }));
            const down = strokes.filter((stroke) => stroke.down);
            const up = strokes.filter((stroke) => !stroke.down);
            assert.ok(down.length > 0 && up.length > 0);
            // Spread through the downstroke...
            for (const stroke of down) {
                assert.ok(
                    stroke.span >= spread * 0.97,
                    `${side} downstroke span ${stroke.span.toFixed(3)} of ${spread.toFixed(3)}`,
                );
            }
            // ...and folded at the elbow and the wrist on the upstroke: the
            // wing tip comes at least a fifth closer to the wing root.
            const folded = Math.min(...up.map((stroke) => stroke.span));
            assert.ok(
                folded <= spread * 0.8,
                `${side} upstroke span ${folded.toFixed(3)} of ${spread.toFixed(3)}`,
            );
        }
    });

    it('keeps each wing panel on its inner neighbour through every clip', () => {
        const model = readBatModel();
        for (const side of sides) {
            for (const joint of ['Elbow', 'Hand'] as const) {
                const { edge, innerPivot, lip, outboard, outerPanel } = seam(
                    model,
                    side,
                    joint,
                );
                assert.ok(lip.length >= 6, `${side} ${joint} seam lip`);
                const restLip = verticesIn(
                    model,
                    model.world(),
                    outerPanel,
                    innerPivot,
                );
                for (const name of ['Bat_Flap', 'Bat_Glide', 'Bat_Roost']) {
                    const clip = model.clip(name);
                    for (const time of clip.times) {
                        const posed = verticesIn(
                            model,
                            model.world(clip.pose(time)),
                            outerPanel,
                            innerPivot,
                        );
                        for (const { index } of lip) {
                            const point = posed[index];
                            const before = restLip[index];
                            assert.ok(point && before);
                            // The outer panel never slides off the inner
                            // one's edge (folding turns it back over it)...
                            assert.ok(
                                outboard(point) <= edge + 0.005,
                                `${name} ${time.toFixed(2)}: ${side} ${joint} seam opens ${(outboard(point) - edge).toFixed(3)}`,
                            );
                            // ...nor lifts off it.
                            assert.ok(
                                Math.abs(point.y - before.y) <=
                                    membraneThickness / 2,
                                `${name} ${time.toFixed(2)}: ${side} ${joint} seam lifts ${(point.y - before.y).toFixed(3)}`,
                            );
                        }
                    }
                }
            }
        }
    });

    it('never leaves the forearm panel sticking out behind the folded wing', () => {
        const model = readBatModel();
        for (const side of sides) {
            const root = `Bat_WingRootPivot_${side}`;
            // How far back (+z) a panel reaches in the wing root's space,
            // which the flap turns about the long axis.
            const back = (world: WorldMatrix, part: string) =>
                Math.max(
                    ...verticesIn(
                        model,
                        world,
                        `Bat_${part}_${side}`,
                        root,
                    ).map((point) => point.z),
                );
            for (const name of ['Bat_Flap', 'Bat_Glide', 'Bat_Roost']) {
                const clip = model.clip(name);
                for (const time of clip.times) {
                    const world = model.world(clip.pose(time));
                    const forearm = back(world, 'OuterMembrane');
                    const rest = Math.max(
                        back(world, 'InnerMembrane'),
                        back(world, 'HandMembrane'),
                    );
                    // The swept hand takes the membrane behind the forearm
                    // with it, so no bare forearm corner trails the wing.
                    assert.ok(
                        forearm <= rest + 0.03,
                        `${name} ${time.toFixed(2)}: ${side} forearm panel trails the wing by ${(forearm - rest).toFixed(3)}`,
                    );
                }
            }
        }
    });

    it('mirrors the R wing from the L wing', () => {
        const model = readBatModel();
        const rest = model.world();
        for (const part of [
            'InnerMembrane',
            'OuterMembrane',
            'HandMembrane',
            'UpperArm',
            'Forearm',
            'FingerFront',
            'FingerMid',
            'FingerBack',
            'ThumbClaw',
        ]) {
            const left = verticesIn(model, rest, `Bat_${part}_L`).map(
                (point) => new Vector3(-point.x, point.y, point.z),
            );
            const right = verticesIn(model, rest, `Bat_${part}_R`);
            assert.equal(right.length, left.length, `${part} vertex count`);
            const gap = Math.max(...right.map((point) => nearest(left, point)));
            assert.ok(
                gap < 1e-4,
                `${part}: R is ${gap.toFixed(4)} off L's mirror`,
            );
        }
    });

    it('stays lazy-loaded and within the bounded runtime asset budget', () => {
        assert.ok(lazyGameAssetNames.includes('Bat'));
        assert.ok(statSync(modelPath).size < 150_000);
        assert.ok(
            gameAssetModels.Bat.url.startsWith('/assets/models/Bat.glb?v='),
        );
    });

    it('cache-busts the GLB with its content hash', () => {
        const expectedVersion = createHash('sha256')
            .update(readFileSync(modelPath))
            .digest('hex')
            .slice(0, 12);
        const manifest: unknown = JSON.parse(
            readFileSync(manifestPath, 'utf8'),
        );
        assert.ok(isRecord(manifest));
        const bat = records(manifest.assets, 'manifest.assets').find(
            (asset) => asset.name === 'Bat',
        );
        assert.ok(bat);
        assert.equal(bat.version, expectedVersion);
        assert.ok(gameAssetModels.Bat.url.endsWith(`?v=${expectedVersion}`));
    });
});
