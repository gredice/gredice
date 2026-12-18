import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GET as unmatched } from '../../app/api/[...unmatched]/route';
import config from '../../vercel.json' with { type: 'json' };

function matchingRoute(pathname: string) {
    return config.routes.find(({ src }) => new RegExp(src).test(pathname));
}

test('rejects backslashes in API paths before the Vercel Next launcher', () => {
    for (const pathname of [
        '/api/feedback%5C',
        '/api/feedback%5c',
        '/api/feedback%5C/',
        '/api/feedback\\',
        '/api/feedback/%5Cextra',
        '/api/other%5C/path',
    ]) {
        const route = matchingRoute(pathname);
        assert.equal(route?.status, 400, pathname);
        // A status alone still lets Vercel look up the original function.
        assert.equal(route?.dest, '/bad-request.txt', pathname);
    }
    const body = new URL('../../public/bad-request.txt', import.meta.url);
    assert.equal(readFileSync(body, 'utf8').trim(), 'Bad Request');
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
        assert.equal(matchingRoute(pathname), undefined, pathname);
    }

    const response = unmatched(
        new Request('https://api.gredice.com/api/unknown'),
    );
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '404 Not Found');
});
