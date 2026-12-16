import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { seasonalMaple } from '@gredice/js/seasonalMaple';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { gameAssetModels } from '../src/data/gameAssetModels.generated';

const root = new URL('../../../', import.meta.url);
function file(path: string) {
    const bytes = readFileSync(new URL(path, root));
    return {
        path,
        bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
    };
}
const name = seasonalMaple.name;
const path = `apps/garden/public/assets/models/${name}.glb`;
const bytes = readFileSync(new URL(path, root));
// Bake indices only. The first frame (including shadows) can then use the
// overview topology without waiting for the runtime's idle simplification.
const { scene } = await new GLTFLoader().parseAsync(
    Uint8Array.from(bytes).buffer,
    '',
);
await MeshoptSimplifier.ready;
function overviewIndices(meshName: string, triangles: number) {
    const mesh = scene.getObjectByName(meshName);
    if (!(mesh instanceof Mesh) || !mesh.geometry.index)
        throw new Error(`Missing indexed mesh ${meshName}`);
    const { position, normal } = mesh.geometry.attributes;
    // Keep the support plane and the six extremes of the silhouette.
    const locks = new Uint8Array(position.count);
    for (let axis = 0; axis < 3; axis++) {
        let min = 0;
        let max = 0;
        for (let i = 1; i < position.count; i++) {
            const value = position.getComponent(i, axis);
            if (value < position.getComponent(min, axis)) min = i;
            if (value > position.getComponent(max, axis)) max = i;
        }
        locks[min] = 1;
        locks[max] = 1;
    }
    if (meshName === 'SeasonalMaple_Wood') {
        // Keep every vertex of the trunk, up to under its fork at 0.6.
        // The boughs nest inside the full crown and can use a coarser
        // profile.
        for (let i = 0; i < position.count; i++) {
            if (position.getY(i) < 0.45) locks[i] = 1;
        }
    }
    const [indices] = MeshoptSimplifier.simplifyWithAttributes(
        Uint32Array.from(mesh.geometry.index.array),
        position.array,
        3,
        normal.array,
        3,
        [0.12, 0.12, 0.12],
        locks,
        triangles * 3,
        0.038,
        ['LockBorder', 'Sparse', 'RegularizeLight'],
    );
    if (indices.length !== triangles * 3)
        throw new Error(
            `Review ${meshName} overview reduction (${indices.length / 3} triangles)`,
        );
    return Array.from(indices);
}
const overview = {
    SeasonalMaple_Full: overviewIndices('SeasonalMaple_Full', 300),
    SeasonalMaple_Wood: overviewIndices('SeasonalMaple_Wood', 299),
};
const overviewPath =
    'packages/game/src/entities/seasonalMapleOverview.generated.ts';
const table = fileURLToPath(new URL(overviewPath, root));
writeFileSync(
    table,
    `// Generated from SeasonalMaple.glb by scripts/build-seasonal-maple-release.ts.
export const mapleOverviewSource = '${file(path).sha256}';
export const mapleOverviewIndices = ${JSON.stringify(overview)};
`,
);
execFileSync(
    fileURLToPath(new URL('../node_modules/.bin/biome', import.meta.url)),
    ['format', '--write', table],
);
const document: {
    meshes: { name: string; primitives: { indices: number }[] }[];
    accessors: { count: number }[];
    materials: unknown[];
} = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
const triangles = document.meshes.reduce(
    (sum, mesh) =>
        sum +
        mesh.primitives.reduce(
            (count, primitive) =>
                count + document.accessors[primitive.indices].count / 3,
            0,
        ),
    0,
);
const release = {
    state: 'unpublished',
    publicationIssue: 5000,
    snapshotDate: '2026-10-22T12:00:00+02:00',
    source: file(`assets/game-assets/${name}.blend`),
    overview: {
        ...file(overviewPath),
        trianglesByMesh: {
            SeasonalMaple_Full: overview.SeasonalMaple_Full.length / 3,
            SeasonalMaple_Wood: overview.SeasonalMaple_Wood.length / 3,
        },
    },
    models: [
        {
            name,
            ...file(path),
            url: `https://vrt.gredice.com${gameAssetModels.SeasonalMaple.url}`,
            triangles,
            trianglesByMesh: Object.fromEntries(
                document.meshes.map((mesh) => [
                    mesh.name,
                    mesh.primitives.reduce(
                        (sum, primitive) =>
                            sum +
                            document.accessors[primitive.indices].count / 3,
                        0,
                    ),
                ]),
            ),
            meshCount: document.meshes.length,
            materialCount: document.materials.length,
        },
    ],
    items: [
        {
            ...seasonalMaple,
            catalogueId: null,
            cover: `https://www.gredice.com/assets/blocks/${name}.webp`,
            topDown: `https://vrt.gredice.com/assets/blocks/top-down/${name}.webp`,
            images: [
                'apps/www/public/assets/blocks',
                'apps/garden/public/assets/blocks/top-down',
            ].flatMap((directory) =>
                ['', '_1', '_2', '_3', '_4'].map((suffix) =>
                    file(`${directory}/${name}${suffix}.webp`),
                ),
            ),
        },
    ],
};
mkdirSync(new URL('docs/seasonal-maple-2026/', root), { recursive: true });
writeFileSync(
    new URL('docs/seasonal-maple-2026/release-manifest.json', root),
    `${JSON.stringify(release, null, 2)}\n`,
);
console.log(JSON.stringify(release.models));
