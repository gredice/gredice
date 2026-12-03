import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Box3, Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    createSlugRig,
    poseSlugRig,
    type SlugAnimationBlend,
    slugRigNodeNames,
} from '../entities/slugs/slugRig';
import { gameAssetModels } from './gameAssetModels.generated';

type JsonRecord = Record<string, unknown>;

const modelPath = fileURLToPath(
    new URL(
        '../../../../apps/garden/public/assets/models/Slug.glb',
        import.meta.url,
    ),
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

function readDocument() {
    const model = readFileSync(modelPath);
    const jsonLength = model.readUInt32LE(12);
    const document: unknown = JSON.parse(
        model.subarray(20, 20 + jsonLength).toString('utf8'),
    );
    assert.ok(isRecord(document));
    return document;
}

async function loadScene() {
    const bytes = readFileSync(modelPath);
    const gltf = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
        ),
        '',
    );
    gltf.scene.updateMatrixWorld(true);
    return gltf.scene;
}

function node(scene: Object3D, name: string) {
    const object = scene.getObjectByName(name);
    assert.ok(object, `Missing ${name}`);
    return object;
}

function mesh(scene: Object3D, name: string) {
    const object = node(scene, name);
    assert.ok(object instanceof Mesh, `${name} must be a mesh`);
    return object;
}

function triangles(object: Mesh) {
    return (
        (object.geometry.index?.count ??
            object.geometry.getAttribute('position').count) / 3
    );
}

function worldBox(scene: Object3D, name: string) {
    return new Box3().setFromObject(node(scene, name), true);
}

function worldPosition(scene: Object3D, name: string) {
    return node(scene, name).getWorldPosition(new Vector3());
}

/** Vertices of mesh `name` in the frame of `frame` (the world without one). */
function vertices(scene: Object3D, name: string, frame?: string) {
    const object = mesh(scene, name);
    const matrix = new Matrix4();
    if (frame) {
        matrix.copy(node(scene, frame).matrixWorld).invert();
    }
    matrix.multiply(object.matrixWorld);
    const position = object.geometry.getAttribute('position');
    return Array.from({ length: position.count }, (_, index) =>
        new Vector3().fromBufferAttribute(position, index).applyMatrix4(matrix),
    );
}

/** `name`'s pivot point in `frame`'s own (posed, stretched) frame. */
function inFrame(scene: Object3D, name: string, frame: string) {
    return worldPosition(scene, name).applyMatrix4(
        new Matrix4().copy(node(scene, frame).matrixWorld).invert(),
    );
}

// Segments front to back; the slug faces world +Z once Slug_Root turns it.
const bodySegments = [
    'Slug_Head',
    'Slug_MiddleBody',
    'Slug_RearBody',
    'Slug_Foot',
] as const;
const joints = [
    ['Slug_Head', 'Slug_MiddleBody', 'Slug_HeadPivot'],
    ['Slug_MiddleBody', 'Slug_RearBody', 'Slug_RearPivot'],
    ['Slug_RearBody', 'Slug_Foot', 'Slug_FootPivot'],
] as const;
const carried = [
    ['Slug_HeadPivot', 'Slug_MiddlePivot'],
    ['Slug_RearPivot', 'Slug_MiddlePivot'],
    ['Slug_MantlePivot', 'Slug_MiddlePivot'],
    ['Slug_FootPivot', 'Slug_RearPivot'],
] as const;
const blends: SlugAnimationBlend[] = [
    { bodyWave: 1, feeding: 0, feelers: 1 },
    { bodyWave: 0.18, feeding: 1, feelers: 1 },
];
const sampleTimes = Array.from({ length: 48 }, (_, index) => index * 0.09);

describe('Slug environment-animal asset', () => {
    it('exports a lightweight, forward-facing rig with animal-specific pivots', () => {
        const document = readDocument();
        const nodes = records(document.nodes, 'Slug.nodes');
        const nodeNames = new Set(nodes.map((node) => node.name));
        for (const expectedName of [
            'Slug_Root',
            'Slug_FootPivot',
            'Slug_RearPivot',
            'Slug_MiddlePivot',
            'Slug_MantlePivot',
            'Slug_HeadPivot',
            'Slug_UpperFeelerPivot_L',
            'Slug_UpperFeelerPivot_R',
            'Slug_LowerFeelerPivot_L',
            'Slug_LowerFeelerPivot_R',
        ]) {
            assert.ok(nodeNames.has(expectedName), `Missing ${expectedName}`);
        }
        const root = nodes.find((node) => node.name === 'Slug_Root');
        assert.ok(root);
        assert.ok(Array.isArray(root.rotation));
        assert.ok(Math.abs(Number(root.rotation[1])) > 0.999);

        const meshes = records(document.meshes, 'Slug.meshes');
        assert.ok(meshes.length >= 12);
        assert.ok(meshes.length <= 24);
    });

    it('puts each body pivot on the ground at the joint its segments share', async () => {
        const scene = await loadScene();
        for (const [front, back, pivot] of joints) {
            const a = worldBox(scene, front);
            const b = worldBox(scene, back);
            // Each segment carries an equal dome past the joint into the
            // other, so the joint is the middle of their overlap.
            const overlap = [
                Math.max(a.min.z, b.min.z),
                Math.min(a.max.z, b.max.z),
            ];
            assert.ok(
                overlap[1] - overlap[0] > 0.3,
                `${front} and ${back} overlap`,
            );
            const at = worldPosition(scene, pivot);
            assert.ok(
                Math.abs(at.z - (overlap[0] + overlap[1]) / 2) < 0.005,
                `${pivot} at its joint`,
            );
            assert.ok(
                Math.abs(at.x) < 1e-6 && Math.abs(at.y) < 1e-6,
                `${pivot} on the ground on the centre line`,
            );
        }
        const head = worldPosition(scene, 'Slug_HeadPivot');
        const rear = worldPosition(scene, 'Slug_RearPivot');
        const middle = worldPosition(scene, 'Slug_MiddlePivot');
        assert.ok(
            middle.distanceTo(head.clone().add(rear).multiplyScalar(0.5)) <
                1e-6,
        );
        const mantle = worldPosition(scene, 'Slug_MantlePivot');
        assert.ok(
            Math.abs(mantle.x - middle.x) < 1e-6 &&
                Math.abs(mantle.z - middle.z) < 1e-6,
        );
        assert.ok(
            mantle.y > 0.1,
            "the mantle turns about the middle's long axis",
        );
        for (const side of ['L', 'R']) {
            // Feelers turn at their roots, inside the head.
            const headBox = worldBox(scene, 'Slug_Head');
            for (const kind of ['Upper', 'Lower']) {
                const root = worldPosition(
                    scene,
                    `Slug_${kind}FeelerPivot_${side}`,
                );
                assert.ok(
                    headBox.containsPoint(root),
                    `${kind} ${side} root in the head`,
                );
                assert.ok(
                    worldBox(scene, `Slug_${kind}Feeler_${side}`).containsPoint(
                        root,
                    ),
                    `${kind} ${side} stalk starts at its pivot`,
                );
            }
        }
        // The pivots carry no rest rotation or scale, which poseSlugRig's
        // chain relies on.
        for (const name of Object.values(slugRigNodeNames)) {
            const pivot = node(scene, name);
            assert.ok(
                pivot.quaternion.angleTo(pivot.quaternion.clone().identity()) <
                    1e-6,
                name,
            );
            assert.ok(
                pivot.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
                name,
            );
        }
    });

    it('draws the middle, the foot and the lower feelers as real parts', async () => {
        const scene = await loadScene();
        const head = worldBox(scene, 'Slug_Head');
        const all = new Box3().setFromObject(node(scene, 'Slug_Root'), true);
        for (const name of ['Slug_MiddleBody', 'Slug_Foot']) {
            assert.ok(
                triangles(mesh(scene, name)) >= 100,
                `${name} is not a nub`,
            );
        }
        // The middle is the body's full section, the foot reaches the tail.
        const middle = worldBox(scene, 'Slug_MiddleBody');
        assert.ok(
            middle.max.x - middle.min.x > 0.95 * (head.max.x - head.min.x),
        );
        assert.ok(middle.max.y > 0.3);
        assert.ok(
            Math.abs(worldBox(scene, 'Slug_Foot').min.z - all.min.z) < 1e-6,
        );
        for (const side of ['L', 'R']) {
            assert.ok(triangles(mesh(scene, `Slug_LowerFeeler_${side}`)) >= 40);
            assert.ok(
                triangles(mesh(scene, `Slug_LowerFeelerTip_${side}`)) >= 40,
            );
            // The knobs stand out in front of the face, clear of the ground.
            const tip = worldBox(scene, `Slug_LowerFeelerTip_${side}`);
            assert.ok(tip.max.z > head.max.z + 0.05);
            assert.ok(tip.min.y > 0.1);
        }
    });

    it('bends and stretches the body without opening a joint or lifting the sole', async () => {
        const scene = await loadScene();
        const rig = createSlugRig(scene);
        // Body segments in the world; the lower feeler knobs in the head's
        // frame, so they count only their own sweep.
        const watched = [
            ...bodySegments.map((name) => [name, undefined] as const),
            ['Slug_LowerFeelerTip_L', 'Slug_HeadPivot'] as const,
            ['Slug_LowerFeelerTip_R', 'Slug_HeadPivot'] as const,
        ];
        const rest = new Map(
            watched.map(([name, frame]) => [
                name,
                vertices(scene, name, frame),
            ]),
        );
        const restOffsets = carried.map(([name, frame]) =>
            inFrame(scene, name, frame),
        );
        const moved = new Map<string, number>();
        let longest = 0;
        let shortest = Infinity;
        for (const blend of blends) {
            for (const now of sampleTimes) {
                poseSlugRig(rig, { blend, now, seed: 4715 });
                scene.updateMatrixWorld(true);
                // Head, rear and mantle ride on the middle, the foot on the
                // rear: in the carrying segment's posed frame they stay put.
                for (const [index, [name, frame]] of carried.entries()) {
                    assert.ok(
                        inFrame(scene, name, frame).distanceTo(
                            restOffsets[index],
                        ) < 1e-5,
                        `${name} rides on ${frame}`,
                    );
                }
                for (const name of bodySegments) {
                    const box = worldBox(scene, name);
                    assert.ok(
                        Math.abs(box.min.y) <= 0.03,
                        `${name} sole within 0.03 at ${now}`,
                    );
                }
                for (const [name, frame] of watched) {
                    const from = rest.get(name) ?? [];
                    const distance = Math.max(
                        ...vertices(scene, name, frame).map((vertex, index) =>
                            vertex.distanceTo(from[index] ?? vertex),
                        ),
                    );
                    moved.set(name, Math.max(moved.get(name) ?? 0, distance));
                }
                const length = new Box3().setFromObject(
                    node(scene, 'Slug_Root'),
                    true,
                );
                longest = Math.max(longest, length.max.z - length.min.z);
                shortest = Math.min(shortest, length.max.z - length.min.z);
            }
        }
        // Measured on the GLB: the wave swings the tail tip 0.15 and the
        // head 0.11, the middle turns and stretches 0.07 at its ends, the
        // knobs sweep 0.1 in the head's frame and the glide changes the
        // slug's length by 0.12 (model units).
        assert.ok((moved.get('Slug_Foot') ?? 0) > 0.1);
        assert.ok((moved.get('Slug_MiddleBody') ?? 0) > 0.04);
        assert.ok((moved.get('Slug_RearBody') ?? 0) > 0.05);
        assert.ok((moved.get('Slug_Head') ?? 0) > 0.07);
        assert.ok((moved.get('Slug_LowerFeelerTip_L') ?? 0) > 0.06);
        assert.ok((moved.get('Slug_LowerFeelerTip_R') ?? 0) > 0.06);
        assert.ok(longest - shortest > 0.08);
    });

    it('keeps distinct cozy anatomy materials', () => {
        const materials = records(readDocument().materials, 'Slug.materials');
        const names = new Set(materials.map((material) => material.name));
        for (const expectedName of [
            'Material.Slug.Body',
            'Material.Slug.BodyLight',
            'Material.Slug.Foot',
            'Material.Slug.Mantle',
            'Material.Slug.MantleSpot',
            'Material.Slug.Eye',
        ]) {
            assert.ok(names.has(expectedName), `Missing ${expectedName}`);
        }
    });

    it('matches the manifest and generated cache-busted registry', () => {
        const expectedVersion = createHash('sha256')
            .update(readFileSync(modelPath))
            .digest('hex')
            .slice(0, 12);
        const manifest: unknown = JSON.parse(
            readFileSync(manifestPath, 'utf8'),
        );
        assert.ok(isRecord(manifest));
        const slug = records(manifest.assets, 'manifest.assets').find(
            (asset) => asset.name === 'Slug',
        );

        assert.ok(slug);
        assert.equal(slug.version, expectedVersion);
        assert.equal(
            gameAssetModels.Slug.url,
            `/assets/models/Slug.glb?v=${expectedVersion}`,
        );
    });
});
