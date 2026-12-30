import assert from 'node:assert/strict';
import test from 'node:test';
import { GET as unmatched } from '../../app/api/[...unmatched]/route';
import {
    DELETE,
    GET,
    OPTIONS,
    PATCH,
    POST,
    PUT,
} from '../../app/api/bad-request/route';
import config from '../../vercel.json' with { type: 'json' };

function matchingRoute(pathname: string) {
    return config.routes.find(({ src }) => new RegExp(src).test(pathname));
}

test('routes backslashes in API and documentation paths to the bad request handler', () => {
    for (const pathname of [
        '/api/feedback%5C',
        '/api/feedback%5c',
        '/api/feedback%5C/',
        '/api/feedback%5C%5C',
        '/api/feedback\\',
        '/api/feedback/%5Cextra',
        '/api/other%5C/path',
        '/docs/auth%5C',
        '/docs/feedback%5c',
        '/checkout%5C',
    ]) {
        const route = matchingRoute(pathname);
        assert.ok(route, pathname);
        assert.equal(route.dest, '/api/bad-request', pathname);
        // Let the handler set the status. A Vercel override changed it in production.
        assert.ok(!('status' in route), pathname);
    }
});

test('the rewrite target returns 400 for every API method', async () => {
    const handlers = { GET, POST, PATCH, PUT, DELETE, OPTIONS };
    for (const [method, handler] of Object.entries(handlers)) {
        const request = new Request('https://api.gredice.com/api/feedback%5C', {
            method,
        });
        const response = await handler(request);
        assert.equal(response.status, 400, method);
        assert.equal(await response.text(), 'Bad Request');
    }
});

test('leaves feedback and ordinary unknown paths to Next', async () => {
    for (const pathname of [
        '/api/feedback',
        '/api/feedback/00000000-0000-4000-8000-000000000001',
        '/api/feedback%255C',
        '/api/directories/pages/zeleni%20vrt',
        '/docs/auth',
        '/docs/auth%255C',
        '/api/feedback?test=%5C',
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
