/**
 * Writes `reducedMulchPieceTable.ts`: the pieces the low quality tier draws
 * of each mulch model (#5926). Run it after a mulch model changes:
 *
 *     pnpm --filter @gredice/game generate:reduced-mulch
 *
 * The unit test in `src/data/mulchAssets.unit.ts` fails until the table
 * matches the models.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    type MulchBlockName,
    mulchBlockNames,
    readMulchPieces,
} from '../src/entities/raisedBed/mulchPatchGeometry';
import { selectReducedMulchPieces } from '../src/entities/raisedBed/reducedMulchPieceSelection';

const tablePath = fileURLToPath(
    new URL(
        '../src/entities/raisedBed/reducedMulchPieceTable.ts',
        import.meta.url,
    ),
);

async function loadModelGeometry(name: MulchBlockName) {
    const file = readFileSync(
        fileURLToPath(
            new URL(
                `../../../apps/garden/public/assets/models/${name}.glb`,
                import.meta.url,
            ),
        ),
    );
    const gltf = await new GLTFLoader().parseAsync(
        Uint8Array.from(file).buffer,
        '',
    );
    // The mesh carries the block's name with an underscore for the space.
    const mesh = gltf.scene.getObjectByName(name.replace('Mulch', 'Mulch_'));
    if (!(mesh instanceof Mesh)) {
        throw new Error(`${name}: no mesh`);
    }
    return mesh.geometry;
}

const entries: string[] = [];
for (const name of [...mulchBlockNames].sort()) {
    const pieces = readMulchPieces(await loadModelGeometry(name));
    // A model exported without its index, UVs or colours reads as no
    // pieces, and would pick none. Stop before the table is written, so the
    // committed one stays as it was.
    if (pieces.length === 0) {
        throw new Error(
            `${name}: no mulch pieces read; the model needs an index, UVs and vertex colours`,
        );
    }
    const pick = selectReducedMulchPieces(name, pieces);
    entries.push(`${name}: ${JSON.stringify(pick)},`);
    console.log(
        `${name}: keeps ${pick.bed.keep.length} of ${pick.bed.pieceCount} pieces in a bed's middle, ${pick.edge.keep.length} at its edge`,
    );
}

writeFileSync(
    tablePath,
    `import type {
    MulchBlockName,
    ReducedMulchPieceSet,
    ReducedMulchPieces,
} from './mulchPatchGeometry';

/**
 * The pieces the low quality tier draws of each mulch model, on a tile in a
 * bed's middle and on any other tile, and how they grow (#5926).
 * \`scripts/generate-reduced-mulch-pieces.ts\` writes this from
 * \`selectReducedMulchPieces\`; do not edit it by hand.
 */
export const reducedMulchPieceTable = {
${entries.join('\n')}
} satisfies Record<
    MulchBlockName,
    Record<ReducedMulchPieceSet, ReducedMulchPieces>
>;
`,
);
execFileSync(
    fileURLToPath(new URL('../node_modules/.bin/biome', import.meta.url)),
    ['format', '--write', tablePath],
    { stdio: 'inherit' },
);
