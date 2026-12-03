import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gameAssetModels } from './gameAssetModels.generated';

type JsonRecord = Record<string, unknown>;

const modelPath = fileURLToPath(
    new URL(
        '../../../../apps/garden/public/assets/models/Frog.glb',
        import.meta.url,
    ),
);
const sourcePath = fileURLToPath(
    new URL('../../../../assets/game-assets/Frog.blend', import.meta.url),
);
const manifestPath = fileURLToPath(
    new URL('../../../../assets/game-assets.json', import.meta.url),
);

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

function numberAt(value: unknown, label: string) {
    assert.equal(typeof value, 'number', `${label} must be a number`);
    return Number(value);
}

function readModel() {
    const model = readFileSync(modelPath);
    const jsonLength = model.readUInt32LE(12);
    const document: unknown = JSON.parse(
        model.subarray(20, 20 + jsonLength).toString('utf8'),
    );
    assert.ok(isRecord(document));
    const binaryStart = 28 + jsonLength;
    const binary = model.subarray(
        binaryStart,
        binaryStart + model.readUInt32LE(20 + jsonLength),
    );
    return { binary, document };
}

function readDocument() {
    return readModel().document;
}

type Vector3Tuple = [number, number, number];
type Box = { max: Vector3Tuple; min: Vector3Tuple };

function vector3(value: unknown, label: string): Vector3Tuple {
    assert.ok(
        Array.isArray(value) && value.length === 3,
        `${label} must be a 3-vector`,
    );
    return [
        numberAt(value[0], `${label}[0]`),
        numberAt(value[1], `${label}[1]`),
        numberAt(value[2], `${label}[2]`),
    ];
}

/** Float rows of a SCALAR or VEC3 accessor, read from the GLB's BIN chunk. */
function readFloatRows(
    document: JsonRecord,
    binary: Buffer,
    accessorIndex: number,
) {
    const accessor = records(document.accessors, 'Frog.accessors')[
        accessorIndex
    ];
    assert.ok(accessor, `Missing accessor ${accessorIndex}`);
    assert.equal(accessor.componentType, 5126, 'Blink keys must be floats');
    const width = accessor.type === 'VEC3' ? 3 : 1;
    assert.ok(width === 3 || accessor.type === 'SCALAR');
    const view = records(document.bufferViews, 'Frog.bufferViews')[
        numberAt(accessor.bufferView, 'accessor.bufferView')
    ];
    assert.ok(view);
    const stride =
        typeof view.byteStride === 'number' ? view.byteStride : width * 4;
    const start =
        (typeof view.byteOffset === 'number' ? view.byteOffset : 0) +
        (typeof accessor.byteOffset === 'number' ? accessor.byteOffset : 0);
    return Array.from(
        { length: numberAt(accessor.count, 'accessor.count') },
        (_, row) =>
            Array.from({ length: width }, (_, column) =>
                binary.readFloatLE(start + row * stride + column * 4),
            ),
    );
}

/** A node's mesh box placed by a translation and scale key (no rotation). */
function placedBox(box: Box, translation: number[], scale: number[]): Box {
    const place = (corner: Vector3Tuple): Vector3Tuple => [
        (translation[0] ?? 0) + (scale[0] ?? 1) * corner[0],
        (translation[1] ?? 0) + (scale[1] ?? 1) * corner[1],
        (translation[2] ?? 0) + (scale[2] ?? 1) * corner[2],
    ];
    return { max: place(box.max), min: place(box.min) };
}

/** How far `inner` reaches past `outer` across and up (glTF x and y). */
function overhang(inner: Box, outer: Box) {
    return Math.max(
        0,
        inner.max[0] - outer.max[0],
        inner.max[1] - outer.max[1],
        outer.min[0] - inner.min[0],
        outer.min[1] - inner.min[1],
    );
}

describe('Frog asset', () => {
    it('keeps an editable original Blender source and typed lazy GLB entry', () => {
        assert.ok(existsSync(sourcePath));
        assert.ok(existsSync(modelPath));

        const manifest: unknown = JSON.parse(
            readFileSync(manifestPath, 'utf8'),
        );
        assert.ok(isRecord(manifest));
        const frog = records(manifest.assets, 'manifest.assets').find(
            (asset) => asset.name === 'Frog',
        );
        assert.ok(frog);
        assert.equal(frog.source, 'Frog.blend');
        assert.equal(frog.output, 'Frog.glb');
        assert.equal(frog.preload, 'lazy');
        assert.ok(Array.isArray(frog.objects));
        assert.ok(frog.objects.length >= 28);
    });

    it('exports the complete frog animation state machine', () => {
        const document = readDocument();
        const animationNames = records(document.animations, 'Frog.animations')
            .map((animation) => animation.name)
            .sort();

        assert.deepEqual(animationNames, [
            'Frog_Blink',
            'Frog_Croak',
            'Frog_Hop',
            'Frog_Idle',
        ]);
    });

    it('closes the eyes in Frog_Blink, with the glints gone while they are shut', () => {
        const { binary, document } = readModel();
        const nodes = records(document.nodes, 'Frog.nodes');
        const meshes = records(document.meshes, 'Frog.meshes');
        const accessors = records(document.accessors, 'Frog.accessors');
        const blink = records(document.animations, 'Frog.animations').find(
            (animation) => animation.name === 'Frog_Blink',
        );
        assert.ok(blink);
        const channels = records(blink.channels, 'Frog_Blink.channels');
        const samplers = records(blink.samplers, 'Frog_Blink.samplers');

        function nodeNamed(name: string) {
            const index = nodes.findIndex((node) => node.name === name);
            const node = nodes[index];
            assert.ok(node, `Missing ${name}`);
            return { index, node };
        }

        function keys(name: string, path: 'scale' | 'translation') {
            const { index } = nodeNamed(name);
            const channel = channels.find(
                (candidate) =>
                    isRecord(candidate.target) &&
                    candidate.target.node === index &&
                    candidate.target.path === path,
            );
            assert.ok(channel, `Frog_Blink must key ${name} ${path}`);
            const sampler =
                samplers[numberAt(channel.sampler, 'channel.sampler')];
            assert.ok(sampler);
            assert.equal(sampler.interpolation, 'LINEAR');
            return {
                times: readFloatRows(
                    document,
                    binary,
                    numberAt(sampler.input, 'sampler.input'),
                ).map((row) => row[0] ?? Number.NaN),
                values: readFloatRows(
                    document,
                    binary,
                    numberAt(sampler.output, 'sampler.output'),
                ),
            };
        }

        function meshBox(name: string): Box {
            const { node } = nodeNamed(name);
            const mesh = meshes[numberAt(node.mesh, `${name}.mesh`)];
            assert.ok(mesh);
            const [primitive] = records(mesh.primitives, `${name} primitives`);
            assert.ok(primitive && isRecord(primitive.attributes));
            const position =
                accessors[numberAt(primitive.attributes.POSITION, 'POSITION')];
            assert.ok(position);
            return {
                max: vector3(position.max, `${name} POSITION.max`),
                min: vector3(position.min, `${name} POSITION.min`),
            };
        }

        for (const side of ['L', 'R']) {
            const eyeName = `Frog_Eye_${side}`;
            const glintName = `Frog_EyeGlint_${side}`;
            const eyeMove = keys(eyeName, 'translation');
            const eyeScale = keys(eyeName, 'scale');
            const glintMove = keys(glintName, 'translation');
            const glintScale = keys(glintName, 'scale');
            const times = eyeMove.times;
            // The old lid clip's timing: 12 frames at 24 fps, half a second.
            assert.equal(times.length, 12);
            assert.ok(Math.abs((times.at(-1) ?? 0) - 0.5) < 1e-4);
            for (const other of [eyeScale, glintMove, glintScale]) {
                assert.deepEqual(other.times, times);
            }

            const eyeBox = meshBox(eyeName);
            const glintBox = meshBox(glintName);
            const at = (
                box: Box,
                move: { values: number[][] },
                scale: { values: number[][] },
                key: number,
            ) =>
                placedBox(box, move.values[key] ?? [], scale.values[key] ?? []);
            const openEye = at(eyeBox, eyeMove, eyeScale, 0);
            const openHeight = openEye.max[1] - openEye.min[1];
            const restGlint = at(glintBox, glintMove, glintScale, 0);
            const restOverhang = overhang(restGlint, openEye);

            // The clip starts and ends on the rest transform the GLB carries.
            for (const key of [0, times.length - 1]) {
                for (const { name, move, scale } of [
                    { move: eyeMove, name: eyeName, scale: eyeScale },
                    { move: glintMove, name: glintName, scale: glintScale },
                ]) {
                    const restMove = vector3(
                        nodeNamed(name).node.translation,
                        `${name}.translation`,
                    );
                    move.values[key]?.forEach((value, axis) => {
                        assert.ok(
                            Math.abs(value - (restMove[axis] ?? 0)) < 1e-6,
                        );
                    });
                    assert.deepEqual(scale.values[key], [1, 1, 1]);
                }
            }

            let shutHeight = 1;
            for (let key = 0; key < times.length; key += 1) {
                const eye = at(eyeBox, eyeMove, eyeScale, key);
                const height = (eye.max[1] - eye.min[1]) / openHeight;
                shutHeight = Math.min(shutHeight, height);
                // The eye squashes onto its dome and never rises off it.
                assert.ok(eye.max[1] <= openEye.max[1] + 1e-6);
                assert.ok(eye.min[1] >= openEye.min[1] - 1e-6);

                const glintSize = Math.max(...(glintScale.values[key] ?? []));
                if (height <= 0.25) {
                    assert.equal(
                        glintSize,
                        0,
                        `${glintName} must be gone while the eye is shut`,
                    );
                } else {
                    // The glint rides on its eye: never further past the
                    // eye's box across or up than at rest.
                    const glint = at(glintBox, glintMove, glintScale, key);
                    assert.ok(
                        overhang(glint, eye) <= restOverhang + 1e-6,
                        `${glintName} leaves its eye at key ${key}`,
                    );
                }
            }
            // Shut, the eye is a thin line: at most 15% of its open height.
            assert.ok(
                shutHeight <= 0.15,
                `${eyeName} only shuts to ${shutHeight}`,
            );
        }

        // Nothing slides the hidden lid nubs any more.
        for (const side of ['L', 'R']) {
            const { index } = nodeNamed(`Frog_Eyelid_${side}`);
            assert.ok(
                channels.every(
                    (channel) =>
                        !isRecord(channel.target) ||
                        channel.target.node !== index,
                ),
            );
        }
    });

    it('retains readable anatomy within the low-poly scene budget', () => {
        const document = readDocument();
        const nodeNames = new Set(
            records(document.nodes, 'Frog.nodes').map((node) => node.name),
        );
        for (const expected of [
            'Frog_Body',
            'Frog_Head',
            'Frog_Throat',
            'Frog_Eyelid_L',
            'Frog_Eyelid_R',
            'Frog_RearThigh_L',
            'Frog_RearThigh_R',
            'Frog_FrontFoot_L',
            'Frog_FrontFoot_R',
        ]) {
            assert.ok(nodeNames.has(expected), `Missing ${expected}`);
        }

        const accessors = records(document.accessors, 'Frog.accessors');
        let triangleCount = 0;
        for (const mesh of records(document.meshes, 'Frog.meshes')) {
            for (const primitive of records(
                mesh.primitives,
                'mesh.primitives',
            )) {
                const indices = primitive.indices;
                if (typeof indices !== 'number') {
                    throw new TypeError('Frog mesh indices must be numeric');
                }
                const accessor = accessors[indices];
                assert.ok(accessor);
                const count = accessor.count;
                if (typeof count !== 'number') {
                    throw new TypeError('Frog index count must be numeric');
                }
                triangleCount += count / 3;
            }
        }
        assert.ok(triangleCount >= 1_000);
        assert.ok(triangleCount <= 2_500);
    });

    it('cache-busts the Frog GLB using its content hash', () => {
        const expectedVersion = createHash('sha256')
            .update(readFileSync(modelPath))
            .digest('hex')
            .slice(0, 12);
        const manifest: unknown = JSON.parse(
            readFileSync(manifestPath, 'utf8'),
        );
        assert.ok(isRecord(manifest));
        const frog = records(manifest.assets, 'manifest.assets').find(
            (asset) => asset.name === 'Frog',
        );
        assert.ok(frog);
        assert.equal(frog.version, expectedVersion);
        assert.ok(gameAssetModels.Frog.url.endsWith(`?v=${expectedVersion}`));
    });
});
