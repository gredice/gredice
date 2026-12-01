import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { queryKeys } from './useRaisedBedAiHistory';

test('AI history for the same bed id stays isolated across gardens and the preview', () => {
    const client = new QueryClient();
    const history = [{ id: 42 }];

    client.setQueryData(queryKeys.byId(12, 1), history);

    assert.deepEqual(client.getQueryData(queryKeys.byId(12, 1)), history);
    assert.equal(client.getQueryData(queryKeys.byId(13, 1)), undefined);
    assert.equal(client.getQueryData(queryKeys.byId(0, 1)), undefined);
    assert.deepEqual(
        client
            .getQueryCache()
            .findAll({ queryKey: queryKeys.byBed(1) })
            .map((query) => query.queryKey),
        [queryKeys.byId(12, 1)],
    );
});
