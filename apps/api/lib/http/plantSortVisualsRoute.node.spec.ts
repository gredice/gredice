import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from './apiRouteTestUtils';

test('plant visual metadata requires bounded IDs and HTTP revalidation', async (t) => {
    const read = t.mock.fn(async (ids: number[]) => ids.map((id) => ({ id })));
    t.mock.module('@gredice/storage', {
        exports: { ...storage, getPublishedPlantSortVisuals: read },
    });
    const { getPlantSortVisuals } = await import(
        '../../app/api/_handlers/data/plantSortVisualsRoute'
    );
    const app = apiTestApp({ getPlantSortVisuals }, '/api/data');
    const path = '/api/data/plant-sort-visuals';
    assert.equal((await app.request(path)).status, 400);
    for (const invalid of [
        '',
        '0',
        '-1',
        '01',
        '1,',
        '1,,2',
        '1&ids=2',
        '1,%202',
        '1e2',
        '1.1',
        '2,x',
        '2147483648',
        Array(101).fill('1').join(','),
    ]) {
        assert.equal((await app.request(`${path}?ids=${invalid}`)).status, 400);
    }
    assert.equal(read.mock.callCount(), 0);
    const response = await app.request(`${path}?ids=206,216`);
    assert.equal(response.status, 200);
    assert.deepEqual(read.mock.calls[0].arguments[0], [206, 216]);
    assert.deepEqual(await response.json(), [{ id: 206 }, { id: 216 }]);
    assert.equal(
        response.headers.get('Cache-Control'),
        'public, max-age=0, s-maxage=0, must-revalidate',
    );
    const largest = Array(100).fill('2147483647').join(',');
    assert.equal((await app.request(`${path}?ids=${largest}`)).status, 200);
});
