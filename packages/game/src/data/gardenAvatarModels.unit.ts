import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { avatarModelScale } from '../entities/avatar/GardenAvatar';
import {
    type GardenAvatarKind,
    gardenAvatarAssetsById,
    getGardenAvatarConfig,
} from '../entities/avatar/gardenAvatarAssets';
import { gameAssetModels } from './gameAssetModels.generated';

type JsonRecord = Record<string, unknown>;

const manifestPath = fileURLToPath(
    new URL('../../../../assets/game-assets.json', import.meta.url),
);

// The pivots `prepareGardenAvatarModel` looks up, with the pivot each hangs
// from (GAME_ART.md, "Avatar"). Two-legged figures share the rest positions
// too (model units, +Y up); flyers, crawlers and hoppers place their own,
// since the code animates them relative to rest.
const figurePivots: Record<string, { at: number[]; parent: string }> = {
    BodyPivot: { at: [0, 0, 0], parent: 'Root' },
    HeadPivot: { at: [0, 1.58, 0], parent: 'Root' },
    ArmPivot_L: { at: [-0.31, 1.16, 0], parent: 'Root' },
    ArmPivot_R: { at: [0.31, 1.16, 0], parent: 'Root' },
    ElbowPivot_L: { at: [0, -0.29, 0], parent: 'ArmPivot_L' },
    ElbowPivot_R: { at: [0, -0.29, 0], parent: 'ArmPivot_R' },
    LegPivot_L: { at: [-0.135, 0.73, 0], parent: 'Root' },
    LegPivot_R: { at: [0.135, 0.73, 0], parent: 'Root' },
    KneePivot_L: { at: [0, -0.3, 0], parent: 'LegPivot_L' },
    KneePivot_R: { at: [0, -0.3, 0], parent: 'LegPivot_R' },
};

const bugPivots: Record<
    Exclude<GardenAvatarKind, 'figure'>,
    Record<string, string>
> = {
    flyer: {
        BodyPivot: 'Root',
        HeadPivot: 'BodyPivot',
        WingPivot_L: 'BodyPivot',
        WingPivot_R: 'BodyPivot',
    },
    crawler: {
        BodyPivot: 'Root',
        HeadPivot: 'BodyPivot',
        ElytraPivot_L: 'BodyPivot',
        ElytraPivot_R: 'BodyPivot',
        LegPivot_L1: 'BodyPivot',
        LegPivot_L2: 'BodyPivot',
        LegPivot_L3: 'BodyPivot',
        LegPivot_R1: 'BodyPivot',
        LegPivot_R2: 'BodyPivot',
        LegPivot_R3: 'BodyPivot',
    },
    hopper: {
        BodyPivot: 'Root',
        HeadPivot: 'BodyPivot',
        FrontLegPivot_L: 'BodyPivot',
        FrontLegPivot_R: 'BodyPivot',
        HindLegPivot_L: 'BodyPivot',
        HindLegPivot_R: 'BodyPivot',
    },
};

function pivotsOf(
    kind: GardenAvatarKind,
): Record<string, { at?: number[]; parent: string }> {
    if (kind === 'figure') return figurePivots;
    return Object.fromEntries(
        Object.entries(bugPivots[kind]).map(([pivot, parent]) => [
            pivot,
            { parent },
        ]),
    );
}

// FarmerAvatar keeps the old figure's material names (GAME_ART.md, "Avatar").
const farmerMaterialNames = [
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

function readManifestAssets() {
    const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
    assert.ok(isRecord(manifest));
    return records(manifest.assets, 'assets');
}

function readAvatar(asset: string) {
    const model = readFileSync(
        fileURLToPath(
            new URL(
                `../../../../apps/garden/public/assets/models/${asset}.glb`,
                import.meta.url,
            ),
        ),
    );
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

type Avatar = ReturnType<typeof readAvatar>;

function nodeIndex(avatar: Avatar, name: string) {
    const index = avatar.nodes.findIndex((node) => node.name === name);
    assert.notEqual(index, -1, `Missing ${name}`);
    return index;
}

/** Rest height of a node's origin above the ground, in model units. */
function restHeight(avatar: Avatar, index: number): number {
    const node = avatar.nodes[index];
    assert.ok(node);
    const [, height = 0] = numbers(
        node.translation ?? [0, 0, 0],
        'translation',
    );
    const parent = avatar.parents.get(index);
    return parent === undefined ? height : height + restHeight(avatar, parent);
}

function primitivesOf(avatar: Avatar, node: JsonRecord) {
    const mesh = avatar.meshes[numeric(node.mesh, `${String(node.name)}.mesh`)];
    assert.ok(mesh, `Missing mesh of ${String(node.name)}`);
    return records(mesh.primitives, `${String(node.name)}.primitives`);
}

function triangles(avatar: Avatar, primitives: JsonRecord[]) {
    return primitives.reduce((total, primitive) => {
        const accessor =
            avatar.accessors[numeric(primitive.indices, 'indices')];
        assert.ok(accessor);
        return total + numeric(accessor.count, 'indices.count') / 3;
    }, 0);
}

/** Lowest and highest point of every mesh at rest, in model units. */
function verticalExtent(avatar: Avatar) {
    let bottom = Number.POSITIVE_INFINITY;
    let top = Number.NEGATIVE_INFINITY;
    avatar.nodes.forEach((node, index) => {
        if (node.mesh === undefined) return;
        const origin = restHeight(avatar, index);
        for (const primitive of primitivesOf(avatar, node)) {
            assert.ok(isRecord(primitive.attributes));
            const accessor =
                avatar.accessors[
                    numeric(primitive.attributes.POSITION, 'POSITION')
                ];
            assert.ok(accessor);
            bottom = Math.min(
                bottom,
                origin + (numbers(accessor.min, 'min')[1] ?? 0),
            );
            top = Math.max(
                top,
                origin + (numbers(accessor.max, 'max')[1] ?? 0),
            );
        }
    });
    return { bottom, top };
}

const avatarAssets = [...new Set(gardenAvatarAssetsById.values())];

describe('garden avatar models', () => {
    it('registers every avatar under the hash of its GLB', () => {
        const manifestAssets = readManifestAssets();
        for (const asset of avatarAssets) {
            const entry = manifestAssets.find(
                (candidate) => candidate.name === asset,
            );
            assert.ok(entry, `${asset} is not in game-assets.json`);
            const version = createHash('sha256')
                .update(readAvatar(asset).model)
                .digest('hex')
                .slice(0, 12);
            assert.equal(entry.version, version, asset);
            assert.equal(
                gameAssetModels[asset].url,
                `/assets/models/${asset}.glb?v=${version}`,
            );
        }
    });

    for (const asset of avatarAssets) {
        describe(asset, () => {
            const avatar = readAvatar(asset);
            const prefix = `${asset}_`;
            const { kind } = getGardenAvatarConfig(asset);

            it('keeps every pivot the avatar code poses where the code expects it', () => {
                for (const [pivot, { at, parent }] of Object.entries(
                    pivotsOf(kind),
                )) {
                    const name = prefix + pivot;
                    const index = nodeIndex(avatar, name);
                    const node = avatar.nodes[index];
                    assert.ok(node);
                    const translation = numbers(
                        node.translation ?? [0, 0, 0],
                        `${name}.translation`,
                    );
                    at?.forEach((expected, axis) => {
                        assert.ok(
                            Math.abs((translation[axis] ?? 0) - expected) <
                                1e-5,
                            `${name} moved on axis ${axis}`,
                        );
                    });
                    assert.equal(node.rotation, undefined, `${name} is turned`);
                    assert.equal(node.scale, undefined, `${name} is scaled`);
                    assert.equal(
                        node.mesh,
                        undefined,
                        `${name} must stay a pivot`,
                    );
                    const parentIndex = avatar.parents.get(index);
                    assert.ok(
                        parentIndex !== undefined,
                        `${name} lost its parent`,
                    );
                    assert.equal(
                        avatar.nodes[parentIndex]?.name,
                        prefix + parent,
                    );
                }
            });

            it('names every node and material after the asset, with matte materials', () => {
                // One types bundle holds every asset's nodes, so names must not collide.
                for (const node of avatar.nodes) {
                    assert.ok(
                        String(node.name).startsWith(prefix),
                        `${String(node.name)} is not named ${prefix}*`,
                    );
                }
                for (const material of avatar.materials) {
                    assert.ok(
                        String(material.name).startsWith(`Material.${asset}.`),
                        `${String(material.name)} is not named Material.${asset}.*`,
                    );
                    assert.ok(isRecord(material.pbrMetallicRoughness));
                    assert.equal(
                        material.pbrMetallicRoughness.metallicFactor,
                        0,
                        `${String(material.name)} must not be metallic`,
                    );
                }
                if (asset === 'FarmerAvatar') {
                    assert.deepEqual(
                        avatar.materials.map(({ name }) => name).sort(),
                        [...farmerMaterialNames].sort(),
                    );
                    for (const mesh of avatar.meshes) {
                        assert.equal(
                            records(mesh.primitives, 'primitives').length,
                            1,
                            `${String(mesh.name)} must use one material`,
                        );
                    }
                }
            });

            it('stays inside the triangle budget, with glints the model LOD leaves alone', () => {
                const total = avatar.meshes.reduce(
                    (sum, mesh) =>
                        sum +
                        triangles(
                            avatar,
                            records(mesh.primitives, 'primitives'),
                        ),
                    0,
                );
                // About 7,000, never more than 8,000 (GAME_ART.md, "Avatar").
                assert.ok(total <= 8_000, `${total} triangles`);
                for (const node of avatar.nodes) {
                    if (node.mesh === undefined) continue;
                    if (!String(node.name).includes('Glint')) continue;
                    assert.ok(
                        triangles(avatar, primitivesOf(avatar, node)) < 60,
                        `${String(node.name)} would be simplified at a distance`,
                    );
                }
            });

            it('stands on the ground (or hovers) at its kind’s size', () => {
                const { bottom, top } = verticalExtent(avatar);
                const lowest = bottom * avatarModelScale;
                const height = top * avatarModelScale;
                if (kind === 'flyer') {
                    // A large bug hovering clear of the ground.
                    assert.ok(lowest >= 0.25, `it hovers only ${lowest} up`);
                    assert.ok(height <= 1.7, `${height} game units tall`);
                    return;
                }
                assert.ok(
                    Math.abs(bottom) < 0.002,
                    `the lowest point is ${bottom} off the ground`,
                );
                if (kind === 'crawler') {
                    // Short and small on the ground.
                    assert.ok(
                        height >= 0.4 && height <= 0.6,
                        `${height} game units tall`,
                    );
                    return;
                }
                if (kind === 'hopper') {
                    // A frog sitting on the ground, a hat on its head.
                    assert.ok(
                        height >= 0.5 && height <= 0.85,
                        `${height} game units tall`,
                    );
                    return;
                }
                // The default figure is 1.65 game units tall.
                assert.ok(
                    height > 1.39 && height < 1.7,
                    `${height} game units tall`,
                );
            });
        });
    }
});
