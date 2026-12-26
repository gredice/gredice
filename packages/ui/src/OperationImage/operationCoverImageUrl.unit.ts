import assert from 'node:assert/strict';
import { test } from 'node:test';

test('versions only registered operation images from the shared asset directory', async (t) => {
    const filesEnv = 'NEXT_PUBLIC_OPERATION_COVER_FILES';
    const versionEnv = 'NEXT_PUBLIC_OPERATION_COVER_VERSION';
    const localEnv = 'NEXT_PUBLIC_LOCAL_OPERATION_COVERS';
    const previousFiles = process.env[filesEnv];
    const previousVersion = process.env[versionEnv];
    const previousLocal = process.env[localEnv];
    t.after(() => {
        if (previousFiles === undefined) delete process.env[filesEnv];
        else process.env[filesEnv] = previousFiles;
        if (previousVersion === undefined) delete process.env[versionEnv];
        else process.env[versionEnv] = previousVersion;
        if (previousLocal === undefined) delete process.env[localEnv];
        else process.env[localEnv] = previousLocal;
    });
    delete process.env[localEnv];
    process.env[filesEnv] =
        'plantPhoto.webp,illustrated/plantPhoto.webp,illustrated/formative-pruning.webp';
    process.env[versionEnv] = 'e5ba00cd7a339736';
    const { getOperationCoverImageUrl } = await import(
        './operationCoverImageUrl'
    );
    const relative = '/assets/operation-icons/illustrated/plantPhoto.webp';
    const absolute =
        'https://www.gredice.com/assets/operation-icons/illustrated/formative-pruning.webp';

    assert.equal(
        getOperationCoverImageUrl(relative),
        `${relative}?v=e5ba00cd7a339736`,
    );
    assert.equal(
        getOperationCoverImageUrl(absolute),
        `${absolute}?v=e5ba00cd7a339736`,
    );
    process.env[localEnv] = 'true';
    assert.equal(
        getOperationCoverImageUrl(absolute),
        '/assets/operation-icons/illustrated/formative-pruning.webp?v=e5ba00cd7a339736',
    );
    const legacy = '/assets/operation-icons/plantPhoto.webp';
    assert.equal(
        getOperationCoverImageUrl(legacy),
        `${legacy}?v=e5ba00cd7a339736`,
    );
    for (const url of [
        '/assets/operation-icons/illustrated/unknown.webp',
        'https://www.gredice.com/assets/operation-icons/illustrated/unknown.webp',
        '/assets/operation-icons/formative-pruning.webp',
        '/assets/operation-icons/illustrated/nested/plantPhoto.webp',
        `${relative}?width=200`,
        `${absolute}#preview`,
        `${absolute}?v=e5ba00cd7a339736`,
        `https://cdn.gredice.com${relative}`,
        `https://www.gredice.com.example.org${relative}`,
        `//www.gredice.com${relative}`,
        `http://www.gredice.com${relative}`,
    ]) {
        assert.equal(getOperationCoverImageUrl(url), url);
    }

    delete process.env[versionEnv];
    assert.equal(getOperationCoverImageUrl(relative), relative);
    assert.equal(getOperationCoverImageUrl(absolute), absolute);
});
