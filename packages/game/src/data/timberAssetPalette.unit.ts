import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Color, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import timberAssetMaterials from '../../../../assets/timber-materials.json';
import { channels, onScreen } from '../../tests/sunlitColor';
import {
    defaultGameWoodColor,
    gameWoodRoughness,
    lightGameWoodColor,
} from '../entities/woodPalette';

const timberRoles = new Map([
    ['timber_dark', { albedo: defaultGameWoodColor, screen: '#dc8427' }],
    ['timber_light', { albedo: lightGameWoodColor, screen: '#f2a53a' }],
    ['timber_deep', { albedo: '#5f3723', screen: '#9c5424' }],
]);

const manifestPath = fileURLToPath(
    new URL('../../../../assets/game-assets.json', import.meta.url),
);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function readNumber(value: unknown): number {
    if (typeof value !== 'number') {
        throw new TypeError(`Expected number, received ${typeof value}`);
    }
    return value;
}

function readModel(assetName: string) {
    const modelPath = fileURLToPath(
        new URL(
            `../../../../apps/garden/public/assets/models/${assetName}.glb`,
            import.meta.url,
        ),
    );
    return readFileSync(modelPath);
}

function readGlbDocument(assetName: string): unknown {
    const model = readModel(assetName);
    const jsonLength = model.readUInt32LE(12);
    return JSON.parse(model.subarray(20, 20 + jsonLength).toString('utf8'));
}

function readMaterials(assetName: string) {
    const document = readGlbDocument(assetName);
    assert.ok(isRecord(document));
    assert.ok(Array.isArray(document.materials));
    return document.materials.filter(isRecord);
}

function readSurfaceProfile(
    materials: Record<string, unknown>[],
    name: string,
) {
    const material = materials.find((candidate) => candidate.name === name);
    assert.ok(material, `Missing material ${name}`);
    assert.ok(isRecord(material.pbrMetallicRoughness));
    const baseColor = material.pbrMetallicRoughness.baseColorFactor;
    assert.ok(Array.isArray(baseColor));
    assert.equal(baseColor.length, 4);
    const metallic = readNumber(
        material.pbrMetallicRoughness.metallicFactor ?? 1,
    );
    const roughness = readNumber(
        material.pbrMetallicRoughness.roughnessFactor ?? 1,
    );
    const emissive = material.emissiveFactor ?? [0, 0, 0];
    assert.ok(Array.isArray(emissive));
    assert.equal(emissive.length, 3);
    return {
        baseColor: baseColor.map(readNumber),
        emissive: emissive.map(readNumber),
        metallic,
        roughness,
    };
}

function readManifestAssets() {
    const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
    assert.ok(isRecord(manifest));
    assert.ok(Array.isArray(manifest.assets));
    return manifest.assets.filter(isRecord);
}

function assertCurrentCacheVersion(
    assetName: string,
    manifestAssets: Record<string, unknown>[],
) {
    const asset = manifestAssets.find(
        (candidate) => candidate.name === assetName,
    );
    assert.ok(asset);
    assert.equal(typeof asset.output, 'string');
    assert.equal(typeof asset.version, 'string');
    const modelPath = fileURLToPath(
        new URL(
            `../../../../apps/garden/public/assets/models/${asset.output}`,
            import.meta.url,
        ),
    );
    const expectedVersion = createHash('sha256')
        .update(readFileSync(modelPath))
        .digest('hex')
        .slice(0, 12);
    assert.equal(asset.version, expectedVersion);
}

describe('timber asset palette', () => {
    const manifestAssets = readManifestAssets();
    const walkway = readMaterials('WoodenWalkway');
    const profiles = new Map([
        [
            'timber_dark',
            readSurfaceProfile(walkway, 'Material.WoodenWalkway.WarmWood'),
        ],
        [
            'timber_light',
            readSurfaceProfile(walkway, 'Material.WoodenWalkway.LightWood'),
        ],
        [
            'timber_deep',
            readSurfaceProfile(walkway, 'Material.WoodenWalkway.Pegs'),
        ],
    ]);

    it('matches the runtime albedos and the sunlit timber roles in GAME_ART.md', () => {
        assert.equal(gameWoodRoughness, 0.55);
        for (const [role, { albedo, screen }] of timberRoles) {
            const profile = profiles.get(role);
            assert.ok(profile);
            assert.equal(profile.metallic, 0);
            assert.deepEqual(profile.emissive, [0, 0, 0]);
            assert.ok(
                Math.abs(profile.roughness - gameWoodRoughness) < 0.000_001,
            );
            assert.equal(profile.baseColor[3], 1);
            assert.equal(
                `#${new Color().fromArray(profile.baseColor).getHexString()}`,
                albedo,
            );
            const shown = onScreen(profile.baseColor.slice(0, 3));
            assert.ok(
                Math.max(...shown) >= 0.55,
                `${role} below the value floor`,
            );
            assert.deepEqual(
                shown.map((channel) => Math.round(channel * 255)),
                channels(screen).map((channel) => Math.round(channel * 255)),
            );
        }
    });

    // The wooden parts on these props share one vertex-coloured mesh
    // with cloth, paper, bedding or cobweb strands.
    for (const [assetName, slot] of Object.entries({
        ChestnutRoastingCart: 'WoodPaper',
        FriendlyGhost: 'Palette',
        HedgehogShelter: 'Palette',
        SupportedCobweb: 'Palette',
    })) {
        // Plain posts with no foot have no deep timber.
        const roles =
            assetName === 'FriendlyGhost' || assetName === 'SupportedCobweb'
                ? (['timber_dark', 'timber_light'] as const)
                : Array.from(timberRoles.keys());
        it(`${assetName} keeps its timber roles in its vertex colours`, async () => {
            const model = readModel(assetName);
            const { scene } = await new GLTFLoader().parseAsync(
                new Uint8Array(model).buffer,
                '',
            );
            const colours = new Set<string>();
            scene.traverse((mesh) => {
                if (
                    !(mesh instanceof Mesh) ||
                    !(mesh.material instanceof MeshStandardMaterial) ||
                    mesh.material.name !== `Material.${assetName}.${slot}`
                )
                    return;
                assert.equal(mesh.material.metalness, 0);
                assert.ok(
                    Math.abs(mesh.material.roughness - gameWoodRoughness) <
                        0.000_001,
                );
                const attribute = mesh.geometry.getAttribute('color');
                const colour = new Color();
                for (let i = 0; i < attribute.count; i++) {
                    colour
                        .fromBufferAttribute(attribute, i)
                        .multiply(mesh.material.color);
                    colours.add(`#${colour.getHexString()}`);
                }
            });
            for (const role of roles) {
                const albedo = timberRoles.get(role)?.albedo;
                assert.ok(
                    albedo && colours.has(albedo),
                    `Missing ${albedo} on ${assetName}`,
                );
            }
            assertCurrentCacheVersion(assetName, manifestAssets);
        });
    }

    for (const [assetName, expectedMaterials] of Object.entries(
        timberAssetMaterials,
    )) {
        it(`${assetName} uses the shared wood profiles and a current cache version`, () => {
            const materials = readMaterials(assetName);
            for (const [materialName, role] of Object.entries(
                expectedMaterials,
            )) {
                const expected = profiles.get(role);
                assert.ok(expected, `Unknown timber role ${role}`);
                assert.deepEqual(
                    readSurfaceProfile(materials, materialName),
                    expected,
                    materialName,
                );
            }
            assertCurrentCacheVersion(assetName, manifestAssets);
        });
    }
});
