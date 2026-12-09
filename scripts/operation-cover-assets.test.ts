import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { readOperationCoverIllustrations } from '../apps/www/generate/read-operation-cover-illustrations.ts';
import { getImageAssetVersion } from './block-image-version.ts';
import { getOperationCoverAssets } from './operation-cover-assets.ts';

test('build settings use the registered covers and their exact version query', async () => {
    const covers = await readOperationCoverIllustrations();
    const { env, localPatterns } = getOperationCoverAssets();
    const legacy = await readdir(
        new URL('../apps/www/public/assets/operation-icons/', import.meta.url),
        { withFileTypes: true },
    );

    assert.deepEqual(
        env.NEXT_PUBLIC_OPERATION_COVER_FILES.split(','),
        [
            ...legacy
                .filter((entry) => entry.isFile() && entry.name.endsWith('.webp'))
                .map((entry) => entry.name),
            ...[...covers.keys()].map((key) => `illustrated/${key}.webp`),
        ].sort(),
    );
    assert.match(env.NEXT_PUBLIC_OPERATION_COVER_VERSION, /^[0-9a-f]{16}$/u);
    const search = `?v=${env.NEXT_PUBLIC_OPERATION_COVER_VERSION}`;
    assert.deepEqual(localPatterns, [
        { pathname: '/assets/operation-icons/*.webp', search },
        { pathname: '/assets/operation-icons/illustrated/*.webp', search },
    ]);
});

test('the image version is stable until a WebP changes', async (t) => {
    const tempDir = await mkdtemp(join(tmpdir(), 'operation-cover-version-'));
    t.after(() => rm(tempDir, { recursive: true, force: true }));
    const directory = pathToFileURL(`${tempDir}/`);

    await writeFile(new URL('plantPhoto.webp', directory), 'previous cover');
    const original = getImageAssetVersion([directory]);

    await writeFile(new URL('prompts.json', directory), '{}');
    await writeFile(new URL('plantPhoto.webp', directory), 'previous cover');
    assert.equal(getImageAssetVersion([directory]), original);

    await writeFile(new URL('plantPhoto.webp', directory), 'refreshed cover');
    assert.notEqual(getImageAssetVersion([directory]), original);
});
