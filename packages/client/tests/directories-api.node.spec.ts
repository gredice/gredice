import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
    directoriesClient,
    getDirectoryEntities,
} from '../src/directories-api';

const originalFetch = globalThis.fetch;

afterEach(() => {
    globalThis.fetch = originalFetch;
});

function response() {
    return new Response(JSON.stringify({ items: [], nextCursor: null }), {
        headers: { 'content-type': 'application/json' },
        status: 200,
    });
}

describe('directoriesClient block catalogue version', () => {
    it('versions the block directory request for the farm-animal homes release', async () => {
        let requestedUrl = '';
        globalThis.fetch = async (input) => {
            requestedUrl =
                input instanceof Request ? input.url : input.toString();
            return response();
        };

        await directoriesClient().GET('/entities/block');

        assert.equal(
            requestedUrl,
            'https://api.gredice.com/api/directories/entities/block?v=farm-animals-2026-08-17-1',
        );
    });

    it('does not version other directory requests', async () => {
        let requestedUrl = '';
        globalThis.fetch = async (input) => {
            requestedUrl =
                input instanceof Request ? input.url : input.toString();
            return response();
        };

        await directoriesClient().GET('/entities/plant');

        assert.equal(
            requestedUrl,
            'https://api.gredice.com/api/directories/entities/plant',
        );
    });
});

it('collects a complete directory through the returned cursor', async () => {
    const requests: URL[] = [];
    globalThis.fetch = async (input) => {
        requests.push(new URL(input instanceof Request ? input.url : input));
        return Response.json({
            items: [{ id: requests.length }],
            nextCursor: requests.length === 1 ? 'page-two' : null,
        });
    };

    const rows = await getDirectoryEntities('/entities/block');
    assert.deepEqual(
        rows.map((item) => item.id),
        [1, 2],
    );
    assert.deepEqual(
        requests.map((url) => url.searchParams.get('cursor')),
        [null, 'page-two'],
    );
    assert.ok(requests.every((url) => url.searchParams.get('limit') === '100'));
});
