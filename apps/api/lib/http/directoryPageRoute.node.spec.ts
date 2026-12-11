import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from './apiRouteTestUtils';

test('directory page lookup distinguishes a missing page from a storage timeout', async (t) => {
    let readFailure: DOMException | undefined;
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getCmsPageBySlug: async () => {
                throw new Error(
                    'Public requests must use the published-page reader',
                );
            },
            getPublishedCmsPageBySlug: async (slug: string) => {
                assert.equal(slug, 'admin');
                if (readFailure) throw readFailure;
                return undefined;
            },
        },
    });
    const { default: directoriesRoutes } = await import(
        '../../app/api/_handlers/directoriesRoutes'
    );
    const app = apiTestApp(directoriesRoutes, '/api/directories');
    const path = '/api/directories/pages/admin';

    const missing = await app.request(path);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: 'Page not found' });

    readFailure = new DOMException('Storage deadline expired', 'TimeoutError');
    const logError = t.mock.method(console, 'error', () => {});
    const failed = await app.request(path);
    assert.equal(failed.status, 500);
    assert.equal(logError.mock.calls[0]?.arguments[0], readFailure);

    readFailure = undefined;
    const next = await app.request(path);
    assert.equal(next.status, 404);
});
