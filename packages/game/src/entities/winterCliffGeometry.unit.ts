import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { getWinterCliffCap, getWinterCliffRun } from './winterCliffGeometry';
import { getWinterTerrainLayout, icicleScale } from './winterTerrainLayout';

async function cliffParts() {
    const bytes = readFileSync(
        new URL(
            '../../../../apps/garden/public/assets/models/WinterCliff.glb',
            import.meta.url,
        ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        '',
    );
    const part = (name: string) => {
        const node = scene.getObjectByName(`WinterCliff_${name}`);
        assert.ok(node instanceof Mesh);
        return node;
    };
    return { cap: part('Cap'), lip: part('Lip'), ice: part('Edges') };
}

function diagonal(mesh: Mesh, sign: number) {
    const p = mesh.geometry.getAttribute('position');
    const n = mesh.geometry.getAttribute('normal');
    const seam = [];
    for (let i = 0; i < p.count; i++) {
        assert.ok(p.getX(i) <= 0.5 && Math.abs(p.getZ(i)) <= 0.5);
        assert.ok(sign * p.getZ(i) <= p.getX(i));
        if (sign * p.getZ(i) !== p.getX(i)) continue;
        assert.ok(p.getX(i) < 0.5);
        assert.ok(Math.abs(n.getX(i) - sign * n.getZ(i)) < 1e-6);
        seam.push([p.getX(i), p.getY(i), n.getX(i), n.getY(i)]);
    }
    assert.ok(seam.length >= 7);
    return seam.sort();
}

test('cliff runs meet on the diagonal with continuous normals even above a step', async () => {
    const { cap, lip, ice } = await cliffParts();
    const layout = { open: 15, inner: 0 };
    const top = getWinterCliffCap(cap, layout.open);
    assert.ok(top.geometry.boundingBox);
    assert.ok(Math.abs(top.geometry.boundingBox.max.x - 0.45) < 1e-6);
    assert.equal(getWinterCliffCap(cap, 0), cap);
    for (const source of [lip, ice]) {
        const original = source.geometry.getAttribute('position').array.slice();
        const run = getWinterCliffRun(source, layout, 0);
        const adjacent = getWinterCliffRun(source, layout, 3);
        assert.equal(run, adjacent);
        assert.equal(
            getWinterCliffRun(source, { open: 1, inner: 0 }, 0),
            source,
        );
        assert.deepEqual(diagonal(run, 1), diagonal(adjacent, -1));
        assert.deepEqual(
            source.geometry.getAttribute('position').array,
            original,
        );
        if (source === ice) {
            const short = getWinterCliffRun(ice, layout, 0, icicleScale(0.2));
            assert.ok(short.geometry.boundingBox);
            assert.ok(short.geometry.boundingBox.min.y > 0.21);
            assert.deepEqual(diagonal(short, 1), diagonal(adjacent, -1));
        }
        let disposed = 0;
        run.geometry.addEventListener('dispose', () => disposed++);
        source.geometry.dispose();
        assert.equal(disposed, 1);
    }
    cap.geometry.dispose();
});

test('inside corners reach the cap only where a diagonal backs the run', async () => {
    const { lip, ice } = await cliffParts();
    const data = getLocalSandboxBlockData();
    const garden = [
        [0, 0],
        [0, 1],
        [1, 1],
    ].map(([x, z]) => ({
        position: new Vector3(x, 0, z),
        blocks: [{ id: `${x}:${z}`, name: 'WinterCliff', rotation: 0 }],
    }));
    for (let rotation = 0; rotation < 4; rotation++) {
        const at = (cells: typeof garden) =>
            getWinterTerrainLayout(
                cells,
                data,
                garden[0].position,
                0,
                rotation,
                true,
            );
        const side = (4 - rotation) % 4;
        const layout = at(garden);
        assert.equal(layout.inner, 1 << side);
        assert.equal(at(garden.slice(0, 2)).inner, 0);
        assert.equal(at([garden[0], garden[2]]).inner, 0);
        for (const source of [lip, ice]) {
            const run = getWinterCliffRun(source, layout, side);
            const p = run.geometry.getAttribute('position');
            const face = [];
            for (let i = 0; i < p.count; i++)
                if (p.getX(i) === 0.5 && p.getZ(i) === 0.5)
                    face.push(p.getY(i));
            assert.ok(face.includes(Math.fround(0.32)));
            if (source === lip) assert.ok(face.includes(Math.fround(0.4)));
        }
    }
});
