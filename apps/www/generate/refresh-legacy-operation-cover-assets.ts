import { writeFile } from 'node:fs/promises';
import {
    legacyOperationCoverDirectory,
    readLegacyOperationCoverAssets,
} from './read-legacy-operation-cover-assets';
import { readOperationCoverIllustrations } from './read-operation-cover-illustrations';

async function main() {
    const illustrations = await readOperationCoverIllustrations();
    const assets = await readLegacyOperationCoverAssets(illustrations);

    await Promise.all(
        [...assets].map(([fileName, bytes]) =>
            writeFile(new URL(fileName, legacyOperationCoverDirectory), bytes),
        ),
    );

    console.log(`Refreshed ${assets.size} legacy operation covers.`);
}

main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
});
