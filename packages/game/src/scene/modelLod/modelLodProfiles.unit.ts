import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    type BufferGeometry,
    CylinderGeometry,
    Group,
    Mesh,
    SphereGeometry,
    TetrahedronGeometry,
    Vector3,
} from 'three';
import {
    mergeGeometries,
    mergeVertices,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gameAssetModels } from '../../data/models';
import { getAutumnPropWindGeometry } from '../autumnPropWind';
import { getModelLodGeometries } from '../modelLodGeometries';
import { pieceError } from '../modelLodTopology';
import {
    getModelLodProfile,
    getModelLodRadius,
    modelLodTierWidestPixels,
    registerModelLodSource,
} from './modelLod';
import { modelLodProfiles, resolveModelLodBudget } from './modelLodProfiles';

function triangleCount(geometry: BufferGeometry) {
    return (geometry.index?.count ?? geometry.attributes.position.count) / 3;
}

test('a profile measures its tiers in pixels at the widest each tier is drawn', () => {
    const profile = {
        medium: { pixels: 2, ratio: 0.12 },
        far: { pixels: 3, ratio: 0.05 },
    };
    const budget = resolveModelLodBudget(profile, 1.5);
    assert.equal(budget.medium.pixel, 3 / modelLodTierWidestPixels.medium);
    assert.equal(budget.far.pixel, 3 / modelLodTierWidestPixels.far);
    assert.equal(budget.medium.pixels, 2);
    assert.equal(budget.far.ratio, 0.05);
});

test('thin pieces cannot vanish, round pieces keep their sides and large pieces use the budget', () => {
    // A 1 px cord may move under half its thickness.
    assert.ok(pieceError(1, 2) < 0.5);
    // A 4 px knob moves less than the model's 2 px.
    assert.ok(pieceError(4, 2) < 1.5);
    assert.equal(pieceError(100, 2), 2);
});

test('every profiled model is a game asset', () => {
    for (const name of Object.keys(modelLodProfiles))
        assert.ok(name in gameAssetModels, name);
});

test('named parts keep their authored detail while the rest of the model has cheaper tiers', () => {
    const profile = modelLodProfiles.Horse;
    assert.ok(profile?.authoredParts?.includes('PintoPatch'));
    const patch = new SphereGeometry(0.4);
    const ear = new SphereGeometry(0.2);
    const root = new Group().add(
        Object.assign(new Mesh(patch), { name: 'Horse_PintoPatch_L' }),
        Object.assign(new Mesh(ear), { name: 'Horse_Ear_L' }),
    );
    registerModelLodSource(root, profile);
    assert.equal(getModelLodRadius(patch), undefined);
    assert.ok(getModelLodRadius(ear));
    patch.dispose();
    ear.dispose();
});

test('a profiled model reduces further than the default and derived geometry keeps its profile', async () => {
    const profile = modelLodProfiles.StoneLarge;
    assert.ok(profile);
    const plain = new SphereGeometry(1, 64, 48);
    const profiled = new SphereGeometry(1, 64, 48);
    registerModelLodSource(new Group().add(new Mesh(plain)));
    registerModelLodSource(new Group().add(new Mesh(profiled)), profile);
    assert.equal(getModelLodProfile(plain), undefined);
    assert.equal(getModelLodProfile(profiled), profile);
    const wind = getAutumnPropWindGeometry(profiled);
    assert.equal(getModelLodProfile(wind), profile);

    const [authored, ...defaults] = (await getModelLodGeometries(plain)).map(
        triangleCount,
    );
    const budgeted = (await getModelLodGeometries(profiled)).map(triangleCount);
    assert.equal(budgeted[0], authored);
    for (const [i, count] of defaults.entries()) {
        assert.ok(budgeted[i + 1] < count, `tier ${i + 1}`);
        assert.ok(budgeted[i + 1] > 0);
    }
    plain.dispose();
    profiled.dispose();
});

function area(geometry: BufferGeometry, from: number, to: number) {
    const position = geometry.attributes.position;
    const index = geometry.index?.array ?? [];
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    let total = 0;
    for (let i = 0; i < index.length; i += 3) {
        if (index[i] < from || index[i] >= to) continue;
        a.fromBufferAttribute(position, index[i]);
        b.fromBufferAttribute(position, index[i + 1]);
        c.fromBufferAttribute(position, index[i + 2]);
        total += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    return total;
}

test('a thin rail keeps its shape and a speck below the budget drops out while the body simplifies', async () => {
    const profile = modelLodProfiles.StoneLarge;
    assert.ok(profile);
    const body = new SphereGeometry(1, 48, 32);
    const rail = new CylinderGeometry(0.02, 0.02, 1.8, 8, 24).translate(
        1.2,
        0,
        0,
    );
    const speck = new TetrahedronGeometry(0.004).translate(0, 1.2, 0);
    const parts = [body, rail, speck];
    const flat = parts.map((part) => part.toNonIndexed().deleteAttribute('uv'));
    const merged = mergeGeometries(flat);
    assert.ok(merged);
    const source = mergeVertices(merged);
    registerModelLodSource(new Group().add(new Mesh(source)), profile);
    const [authored, medium, far] = await getModelLodGeometries(source);
    assert.ok(triangleCount(far) < triangleCount(authored) * 0.3);
    assert.ok(triangleCount(medium) < triangleCount(authored));

    // Welding keeps the parts in order, so each part's vertices follow the last.
    const [bodyCount, railCount] = flat.map(
        (part) => mergeVertices(part).attributes.position.count,
    );
    const [railFrom, railTo] = [bodyCount, bodyCount + railCount];
    const end = source.attributes.position.count;
    assert.ok(area(authored, railTo, end) > 0);
    for (const level of [medium, far]) {
        assert.ok(
            area(level, railFrom, railTo) >
                0.8 * area(authored, railFrom, railTo),
        );
    }
    assert.equal(area(far, railTo, end), 0);
    for (const part of [...parts, ...flat, merged, source]) part.dispose();
});
