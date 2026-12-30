import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import storybookBadRequest from '../apps/storybook/api/bad-request.mjs';

// Next's local server skips vercel.json. Check the actual rules separately.
for (const [app, page] of Object.entries({
    api: '/docs/auth',
    app: '/admin',
    delivery: '/privatnost',
    farm: '/garden',
    garden: '/kestenijada',
    news: '/novosti/sto-je-novo',
    status: '/live',
    storybook: '/index.html',
    www: '/biljke',
})) {
    test(app + ' routes only malformed paths to the 400 handler', () => {
        const file = new URL(
            '../apps/' + app + '/vercel.json',
            import.meta.url,
        );
        const { routes } = JSON.parse(readFileSync(file, 'utf8'));
        const match = (path) =>
            routes.find(({ src }) => new RegExp(src).test(path));
        const dest =
            app === 'news' ? '/novosti/api/bad-request' : '/api/bad-request';
        for (const path of [
            page + '%5C',
            page + '%5c/',
            page + '\\',
            page + '/a%5Cb',
            '/novosti%5C',
            '/api/feedback%5C%5C',
            '/%5c?x=1',
        ]) {
            const route = match(path);
            assert.equal(route?.dest, dest, path);
            assert.ok(!('status' in route), path);
        }
        for (const path of [
            '/',
            page,
            dest,
            page + '?search=%5C',
            page + '%255C',
            '/zeleni%20vrt/%C4%8Daj',
            '/unknown',
            '/_next/static/main.js',
        ]) {
            assert.notEqual(match(path)?.dest, dest, path);
        }
    });
}

test('Storybook responds without serving the static HTML', async (t) => {
    const server = createServer(storybookBadRequest);
    t.after(() => server.close());
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const response = await fetch(
        'http://127.0.0.1:' + server.address().port + '/index.html%5C',
    );
    assert.equal(response.status, 400);
    assert.match(response.headers.get('content-type'), /^text\/plain/);
    assert.equal(await response.text(), 'Bad Request');
});
