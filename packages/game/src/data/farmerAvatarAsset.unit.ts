import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { avatarModelScale } from '../entities/avatar/GardenAvatar';
import { gameAssetModels } from './gameAssetModels.generated';

type JsonRecord = Record<string, unknown>;

const manifestPath = fileURLToPath(
    new URL('../../../../assets/game-assets.json', import.meta.url),
);
const modelPath = fileURLToPath(
    new URL(
        '../../../../apps/garden/public/assets/models/FarmerAvatar.glb',
        import.meta.url,
    ),
);

// The pivots `prepareGardenAvatarModel` looks up, with the rest position
// three.js loads for each (model units, +Y up) and the pivot it hangs from.
const pivots: Record<string, { at: number[]; parent: string }> = {
    FarmerAvatar_BodyPivot: { at: [0, 0, 0], parent: 'FarmerAvatar_Root' },
    FarmerAvatar_HeadPivot: { at: [0, 1.58, 0], parent: 'FarmerAvatar_Root' },
    FarmerAvatar_ArmPivot_L: {
        at: [-0.31, 1.16, 0],
        parent: 'FarmerAvatar_Root',
    },
    FarmerAvatar_ArmPivot_R: {
        at: [0.31, 1.16, 0],
        parent: 'FarmerAvatar_Root',
    },
    FarmerAvatar_ElbowPivot_L: {
        at: [0, -0.29, 0],
        parent: 'FarmerAvatar_ArmPivot_L',
    },
    FarmerAvatar_ElbowPivot_R: {
        at: [0, -0.29, 0],
        parent: 'FarmerAvatar_ArmPivot_R',
    },
    FarmerAvatar_LegPivot_L: {
        at: [-0.135, 0.73, 0],
        parent: 'FarmerAvatar_Root',
    },
    FarmerAvatar_LegPivot_R: {
        at: [0.135, 0.73, 0],
        parent: 'FarmerAvatar_Root',
    },
    FarmerAvatar_KneePivot_L: {
        at: [0, -0.3, 0],
        parent: 'FarmerAvatar_LegPivot_L',
    },
    FarmerAvatar_KneePivot_R: {
        at: [0, -0.3, 0],
        parent: 'FarmerAvatar_LegPivot_R',
    },
};

// The rig's material names. A redesign recolours them and never renames
// them (GAME_ART.md, "Avatar").
const materialNames = [
    'Boots',
    'BootSoles',
    'Brass',
    'EyeGlint',
    'Eyes',
    'Hair',
    'HatBand',
    'OverallsLight',
    'OverallsNavy',
    'ShirtPlaid',
    'ShirtRed',
    'Skin',
    'SkinShadow',
    'Straw',
    'StrawLight',
    'Sunflower',
    'SunflowerCenter',
].map((name) => `Material.FarmerAvatar.${name}`);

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
    if (typeof value !== 'number') {
        assert.fail(`${label} must be numeric`);
    }
    return value;
}

function numbers(value: unknown, label: string) {
    assert.ok(Array.isArray(value), `${label} must be an array`);
    return value.map((item, index) => numeric(item, `${label}[${index}]`));
}

function readAvatar() {
    const model = readFileSync(modelPath);
    const jsonLength = model.readUInt32LE(12);
    const document: unknown = JSON.parse(
        model.subarray(20, 20 + jsonLength).toString('utf8'),
    );
    assert.ok(isRecord(document));
    const nodes = records(document.nodes, 'nodes');
    const parents = new Map<number, number>();
    nodes.forEach((node, index) => {
        for (const child of numbers(node.children ?? [], 'children')) {
            parents.set(child, index);
        }
    });
    return {
        accessors: records(document.accessors, 'accessors'),
        materials: records(document.materials, 'materials'),
        meshes: records(document.meshes, 'meshes'),
        model,
        nodes,
        parents,
    };
}

function nodeIndex(nodes: JsonRecord[], name: string) {
    const index = nodes.findIndex((node) => node.name === name);
    assert.notEqual(index, -1, `Missing ${name}`);
    return index;
}

/** Rest height of a node's origin above the ground, in model units. */
function restHeight(
    avatar: ReturnType<typeof readAvatar>,
    index: number,
): number {
    const node = avatar.nodes[index];
    assert.ok(node);
    const [, height = 0] = numbers(
        node.translation ?? [0, 0, 0],
        'translation',
    );
    const parent = avatar.parents.get(index);
    return parent === undefined ? height : height + restHeight(avatar, parent);
}

function meshOf(avatar: ReturnType<typeof readAvatar>, nodeName: string) {
    const node = avatar.nodes[nodeIndex(avatar.nodes, nodeName)];
    assert.ok(node);
    const mesh = avatar.meshes[numeric(node.mesh, `${nodeName}.mesh`)];
    assert.ok(mesh, `Missing mesh of ${nodeName}`);
    return records(mesh.primitives, `${nodeName}.primitives`);
}

function triangles(
    avatar: ReturnType<typeof readAvatar>,
    primitives: JsonRecord[],
) {
    return primitives.reduce((total, primitive) => {
        const accessor =
            avatar.accessors[numeric(primitive.indices, 'indices')];
        assert.ok(accessor);
        return total + numeric(accessor.count, 'indices.count') / 3;
    }, 0);
}

function verticalBounds(
    avatar: ReturnType<typeof readAvatar>,
    nodeName: string,
) {
    const [primitive] = meshOf(avatar, nodeName);
    assert.ok(primitive && isRecord(primitive.attributes));
    const accessor =
        avatar.accessors[numeric(primitive.attributes.POSITION, 'POSITION')];
    assert.ok(accessor);
    const origin = restHeight(avatar, nodeIndex(avatar.nodes, nodeName));
    return {
        bottom: origin + (numbers(accessor.min, 'min')[1] ?? 0),
        top: origin + (numbers(accessor.max, 'max')[1] ?? 0),
    };
}

describe('FarmerAvatar runtime asset', () => {
    it('is registered under the hash of its GLB', () => {
        const avatar = readAvatar();
        const manifest: unknown = JSON.parse(
            readFileSync(manifestPath, 'utf8'),
        );
        assert.ok(isRecord(manifest));
        const asset = records(manifest.assets, 'assets').find(
            (candidate) => candidate.name === 'FarmerAvatar',
        );
        assert.ok(asset);
        const version = createHash('sha256')
            .update(avatar.model)
            .digest('hex')
            .slice(0, 12);

        assert.equal(asset.version, version);
        assert.equal(
            gameAssetModels.FarmerAvatar.url,
            `/assets/models/FarmerAvatar.glb?v=${version}`,
        );
    });

    it('keeps every pivot the avatar code poses where the code expects it', () => {
        const avatar = readAvatar();

        for (const [name, { at, parent }] of Object.entries(pivots)) {
            const index = nodeIndex(avatar.nodes, name);
            const node = avatar.nodes[index];
            assert.ok(node);
            const translation = numbers(
                node.translation ?? [0, 0, 0],
                `${name}.translation`,
            );
            at.forEach((expected, axis) => {
                assert.ok(
                    Math.abs((translation[axis] ?? 0) - expected) < 1e-5,
                    `${name} moved on axis ${axis}`,
                );
            });
            assert.equal(node.rotation, undefined, `${name} is turned`);
            assert.equal(node.scale, undefined, `${name} is scaled`);
            assert.equal(node.mesh, undefined, `${name} must stay a pivot`);
            const parentIndex = avatar.parents.get(index);
            assert.ok(parentIndex !== undefined, `${name} lost its parent`);
            assert.equal(avatar.nodes[parentIndex]?.name, parent);
        }
    });

    it('keeps the material names and one material on every mesh', () => {
        const avatar = readAvatar();

        assert.deepEqual(
            avatar.materials.map((material) => material.name).sort(),
            [...materialNames].sort(),
        );
        for (const material of avatar.materials) {
            assert.ok(isRecord(material.pbrMetallicRoughness));
            assert.equal(
                material.pbrMetallicRoughness.metallicFactor,
                0,
                `${String(material.name)} must not be metallic`,
            );
        }
        for (const mesh of avatar.meshes) {
            assert.equal(
                records(mesh.primitives, 'primitives').length,
                1,
                `${String(mesh.name)} must use one material`,
            );
        }
    });

    it('stays inside the triangle budget, with glints the model LOD leaves alone', () => {
        const avatar = readAvatar();
        const total = avatar.meshes.reduce(
            (sum, mesh) =>
                sum + triangles(avatar, records(mesh.primitives, 'primitives')),
            0,
        );

        // About 6,000, never more than 15% over (GAME_ART.md, "Avatar").
        assert.ok(total <= 6_900, `${total} triangles`);
        for (const side of ['L', 'R']) {
            const glint = `FarmerAvatar_EyeGlint_${side}`;
            assert.ok(
                triangles(avatar, meshOf(avatar, glint)) < 60,
                `${glint} would be simplified at a distance`,
            );
        }
    });

    it('stands on the ground and stays close to the height of the old figure', () => {
        const avatar = readAvatar();

        for (const side of ['L', 'R']) {
            const sole = verticalBounds(
                avatar,
                `FarmerAvatar_BootSole_${side}`,
            );
            assert.ok(
                Math.abs(sole.bottom) < 0.002,
                `sole ${side} is ${sole.bottom} off the ground`,
            );
        }
        const height =
            Math.max(
                ...['HatCrown', 'HatBand', 'HatBrim'].map(
                    (part) =>
                        verticalBounds(avatar, `FarmerAvatar_${part}`).top,
                ),
            ) * avatarModelScale;
        // The old figure was 1.54 game units tall; 10% either way.
        assert.ok(height > 1.39 && height < 1.7, `${height} game units tall`);
    });
});
