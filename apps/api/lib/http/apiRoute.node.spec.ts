import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { setCookie } from './apiCookies';
import { apiOptions, defineApiRoute, validator } from './apiRoute';

test('native preflight preserves the allowed headers, methods, and both cache keys', () => {
    const request = new Request('https://api.gredice.com/api/gardens', {
        method: 'OPTIONS',
        headers: {
            Origin: 'https://vrt.gredice.com',
            'Access-Control-Request-Method': 'PATCH',
            'Access-Control-Request-Headers':
                'authorization,content-type,x-gredice-expected-user-id,x-gredice-garden-id',
        },
    });

    const response = apiOptions(request);

    assert.equal(response.status, 204);
    assert.equal(response.statusText, 'No Content');
    assert.equal(response.body, null);
    assert.equal(
        response.headers.get('access-control-allow-origin'),
        'https://vrt.gredice.com',
    );
    assert.equal(
        response.headers.get('access-control-allow-credentials'),
        'true',
    );
    assert.equal(
        response.headers.get('access-control-allow-headers'),
        'Origin,Content-Type,Authorization,X-Gredice-Expected-User-Id,X-Gredice-Expected-Account-Id,X-Gredice-Garden-Id,X-Gredice-Raised-Bed-Id,X-Garden-Preview-Phase,X-Garden-Preview-Source-Revision,X-Garden-Preview-Renderer-Version',
    );
    assert.equal(
        response.headers.get('access-control-allow-methods'),
        'OPTIONS,GET,POST,PUT,DELETE,PATCH',
    );
    assert.equal(
        response.headers.get('vary'),
        'Origin, Access-Control-Request-Headers',
    );

    assert.equal(
        apiOptions(
            new Request(request.url, {
                headers: { Origin: 'https://example.com' },
            }),
        ).headers.has('access-control-allow-origin'),
        false,
    );
});

test('native handlers preserve middleware headers and separate cookies on a redirect', async () => {
    const route = defineApiRoute()(
        '/:language/callback',
        async (context, next) => {
            setCookie(context, 'gredice_session', 'access');
            await next();
            context.header('Cache-Control', 'private, no-store');
        },
        (context) => {
            setCookie(context, 'gredice_refresh', 'refresh');
            context.header('Vary', 'Accept-Encoding');
            return context.redirect(
                `https://vrt.gredice.com/${context.req.param('language')}/voćnjak`,
            );
        },
    );

    const response = await route.handler(
        new Request('https://api.gredice.com/api/auth/hr/callback', {
            headers: { Origin: 'https://vrt.gredice.com' },
        }),
        { params: Promise.resolve({ language: 'hr' }) },
    );

    assert.equal(response.status, 302);
    assert.equal(
        response.headers.get('location'),
        'https://vrt.gredice.com/hr/vo%C4%87njak',
    );
    assert.equal(response.headers.get('vary'), 'Accept-Encoding, Origin');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(response.headers.getSetCookie(), [
        'gredice_session=access; Path=/',
        'gredice_refresh=refresh; Path=/',
    ]);
});

test('native validation keeps repeated queries and the body error contract', async () => {
    const route = defineApiRoute()(
        '/',
        validator('query', z.object({ ids: z.array(z.coerce.number()) })),
        validator('json', z.object({ name: z.string() })),
        (context) =>
            context.json({
                ids: context.req.valid('query').ids,
                name: context.req.valid('json').name,
            }),
    );

    const response = await route.request('/?ids=1&ids=2', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/merge-patch+json ; charset=utf-8',
        },
        body: JSON.stringify({ name: 'Vrt' }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ids: [1, 2], name: 'Vrt' });

    const malformed = await route.request('/?ids=1&ids=2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{',
    });
    assert.equal(malformed.status, 400);
    assert.equal(await malformed.text(), 'Malformed JSON in request body');
});
