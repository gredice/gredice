import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { localSandboxGardenId } from '../localSandboxGarden';
import {
    raisedBedSensorHistoryQueryKey,
    raisedBedSensorsQueryKey,
} from './raisedBedSensorQueryKeys';

test('sensor caches are isolated for matching bed and sensor IDs in each garden', () => {
    const cache = new QueryClient();
    const bedId = 1;
    const liveGardenId = 101;
    const otherGardenId = 102;
    const listKey = raisedBedSensorsQueryKey(liveGardenId, bedId);
    const historyKey = raisedBedSensorHistoryQueryKey(
        liveGardenId,
        bedId,
        5,
        'soil_moisture',
        3,
    );

    cache.setQueryData(listKey, [{ id: 5, value: '46' }]);
    cache.setQueryData(historyKey, {
        values: [{ timestamp: 1000, value: 46 }],
    });

    for (const gardenId of [localSandboxGardenId, otherGardenId]) {
        assert.equal(
            cache.getQueryData(raisedBedSensorsQueryKey(gardenId, bedId)),
            undefined,
        );
        assert.equal(
            cache.getQueryData(
                raisedBedSensorHistoryQueryKey(
                    gardenId,
                    bedId,
                    5,
                    'soil_moisture',
                    3,
                ),
            ),
            undefined,
        );
    }
    assert.deepEqual(historyKey.slice(0, listKey.length), listKey);
    assert.equal(
        cache.getQueryCache().findAll({ queryKey: listKey }).length,
        2,
    );
    cache.clear();
});
