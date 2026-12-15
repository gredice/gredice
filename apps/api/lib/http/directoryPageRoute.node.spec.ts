import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from './apiRouteTestUtils';

test('directory page lookup distinguishes public misses, storage failures and private drafts', async (t) => {
    let readFailure: DOMException | undefined;
    const preview = t.mock.fn(async (slug: string) => ({
        slug,
        title: 'Preview',
        state: 'draft',
        publishedAt: null,
    }));
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getCmsPageBySlug: preview,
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
    assert.equal(missing.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(await missing.json(), { error: 'Page not found' });

    readFailure = new DOMException('Storage deadline expired', 'TimeoutError');
    const logError = t.mock.method(console, 'error', () => {});
    const failed = await app.request(path);
    assert.equal(failed.status, 500);
    assert.equal(logError.mock.calls[0]?.arguments[0], readFailure);

    readFailure = undefined;
    const next = await app.request(path);
    assert.equal(next.status, 404);

    const secret =
        process.env.CMS_PAGES_PREVIEW_SECRET?.trim() || 'local-preview-secret';
    const denied = await app.request(`${path}?draft=1`, {
        headers: { 'x-preview-secret': `${secret}-invalid` },
    });
    assert.equal(denied.status, 404);
    assert.equal(preview.mock.callCount(), 0);

    const draft = await app.request(`${path}/guide?draft=1`, {
        headers: { 'x-preview-secret': secret },
    });
    assert.equal(draft.status, 200);
    assert.equal(draft.headers.get('Cache-Control'), 'private, no-store');
    assert.equal((await draft.json()).slug, 'admin/guide');
    assert.equal(preview.mock.callCount(), 1);
});
