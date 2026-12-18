import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from './apiRouteTestUtils';

test('directory details require a canonical ID and matching published entity', async (t) => {
    const faq = { id: 42, entityType: { name: 'faq' } };
    const published = t.mock.fn(async (id: number, _type: string) =>
        id === 1 ? null : faq,
    );
    t.mock.module('@gredice/storage', {
        exports: { ...storage, getPublishedEntityFormatted: published },
    });
    const { default: routes } = await import(
        '../../app/api/_handlers/directoriesRoutes'
    );
    const app = apiTestApp(routes, '/api/directories');
    const read = (id: string, type = 'faq') =>
        app.request(`/api/directories/entities/${type}/${id}`);

    for (const id of [
        '0',
        '-1',
        '+42',
        '042',
        '42.0',
        '42x',
        '4.2e1',
        '0x2a',
        '%2042',
        'NaN',
        'Infinity',
        '2147483648',
        '9007199254740993',
    ]) {
        const response = await read(id);
        assert.equal(response.status, 400, id);
        assert.deepEqual(await response.json(), { error: 'Invalid entityId' });
    }
    assert.equal(published.mock.callCount(), 0);

    const response = await read('42');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), faq);
    assert.equal(
        response.headers.get('Cache-Control'),
        'public, max-age=0, s-maxage=0, must-revalidate',
    );
    assert.equal((await read('42', 'plant')).status, 404);
    assert.equal((await read('1')).status, 404);
    assert.equal((await read('2147483647')).status, 404);
    assert.deepEqual(
        published.mock.calls.map((call) => call.arguments),
        [
            [42, 'faq'],
            [42, 'plant'],
            [1, 'faq'],
            [2147483647, 'faq'],
        ],
    );
});
