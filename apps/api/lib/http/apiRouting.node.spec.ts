import assert from 'node:assert/strict';
import test from 'node:test';
import { GET as unmatched } from '../../app/api/[...unmatched]/route';
import config from '../../vercel.json' with { type: 'json' };

function routingStatus(pathname: string) {
    return config.routes.find(({ src }) => new RegExp(src).test(pathname))
        ?.status;
}

test('rejects backslashes in API paths before the Vercel Next launcher', () => {
    for (const pathname of [
        '/api/feedback%5C',
        '/api/feedback%5c',
        '/api/feedback\\',
        '/api/feedback/%5Cextra',
        '/api/other%5C/path',
    ]) {
        assert.equal(routingStatus(pathname), 400, pathname);
    }
});

test('leaves feedback and ordinary unknown paths to Next', async () => {
    for (const pathname of [
        '/api/feedback',
        '/api/feedback/00000000-0000-4000-8000-000000000001',
        '/api/feedback%255C',
        '/api/directories/pages/zeleni%20vrt',
        '/docs/feedback%5C',
        '/api/unknown',
    ]) {
        assert.equal(routingStatus(pathname), undefined, pathname);
    }

    const response = unmatched(
        new Request('https://api.gredice.com/api/unknown'),
    );
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '404 Not Found');
});
