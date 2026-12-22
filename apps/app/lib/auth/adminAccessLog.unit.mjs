import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { sep } from 'node:path';
import { mock, test } from 'node:test';
import server from 'next/dist/compiled/react-server-dom-webpack/server.node.js';
import { NextRequest } from 'next/server';
import React from 'react';
import config from '../../next.config.ts';

process.env.ADMIN_PAGE_TEMPLATES = config.env.ADMIN_PAGE_TEMPLATES;
process.env.VERCEL = '1';
const logs = [];
const context = {
    userId: 'private-id',
    user: { userName: 'private@example.test' },
    accountId: 'private-account',
};
let requestHeaders;
let failure;
let enabled = true;
let exporterBroken = false;
let flushes = 0;
function interrupt(status) {
    throw Object.assign(new Error('Next auth interrupt'), {
        digest: `NEXT_HTTP_ERROR_FALLBACK;${status}`,
    });
}
mock.module('@posthog/next', {
    exports: {
        postHogMiddleware:
            ({ response }) =>
            async () =>
                response,
    },
});
mock.module('next/navigation', {
    exports: {
        unauthorized: () => interrupt(401),
        forbidden: () => interrupt(403),
    },
});
mock.module('next/headers', {
    exports: {
        cookies: async () => new Map(),
        headers: async () => requestHeaders,
    },
});
mock.module('@gredice/storage', { exports: { getUser: () => assert.fail() } });
mock.module('./sessionRefresh.ts', {
    exports: { refreshSessionIfNeeded: async () => null },
});
mock.module('./baseAuth.ts', {
    exports: {
        baseAuth: async () => {
            if (failure) throw failure;
            return context;
        },
        baseWithAuth: null,
        clearCookie: null,
        createJwt: null,
        setCookie: null,
        verifyAccessJwt: null,
        verifyJwt: null,
    },
});
mock.module('../posthog-server.ts', {
    exports: {
        POSTHOG_SERVICE_NAME: 'gredice-app',
        isPostHogLoggingEnabled: () => enabled,
        getPostHogLogger: () => ({
            emit(record) {
                if (exporterBroken) throw new Error('export failed');
                logs.push(record);
            },
        }),
        flushPostHogLogs: async () => {
            flushes++;
        },
    },
});
const { adminPageHeaders, readAdminPage } = await import(
    '../../src/adminPageRequest.ts'
);
const { auth } = await import('./auth.ts');
const { default: proxy } = await import('../../proxy.ts');

function page(path, rsc = false, extra = {}) {
    return adminPageHeaders(
        path,
        'GET',
        new Headers({
            'x-gredice-admin-page': '/admin/sensors',
            'x-gredice-admin-format': 'rsc',
            'x-vercel-id': 'private-id',
            'x-request-id': 'private-id',
            cookie: 'session=private-cookie',
            authorization: 'Bearer private-token',
            'user-agent': 'private-agent',
            referer: 'https://example.test/?q=private-query',
            ...(rsc ? { rsc: '1' } : {}),
            ...extra,
        }),
    );
}

test('every page uses its exact filesystem template for HTML and RSC', () => {
    const files = globSync('**/page.tsx', {
        cwd: new URL('../../app/admin/', import.meta.url),
    });
    assert.ok(files.includes('page.tsx') && files.includes('sensors/page.tsx'));
    for (const file of files) {
        const route = ['/admin', ...file.split(sep).slice(0, -1)].join('/');
        const path = route.replace(/\[\w+\]/g, 'private-id');
        assert.deepEqual(
            readAdminPage(page(path)),
            { route, format: 'html' },
            file,
        );
        assert.deepEqual(
            readAdminPage(page(path, true)),
            { route, format: 'rsc' },
            file,
        );
    }
});

test('proxy forwards only the template and request format to the renderer', async () => {
    assert.equal(config.skipProxyUrlNormalize, true);
    const request = new NextRequest(
        'https://example.test/admin/users/private-id?q=private-query',
        {
            headers: {
                rsc: '1',
                'x-gredice-admin-format': 'html',
                'x-gredice-admin-page': '/admin/sensors',
            },
        },
    );
    const response = await proxy(request);
    const forwarded = new Headers();
    for (const [key, value] of response.headers) {
        const prefix = 'x-middleware-request-';
        if (key.startsWith(prefix))
            forwarded.set(key.slice(prefix.length), value);
    }
    assert.deepEqual(readAdminPage(forwarded), {
        route: '/admin/users/[userId]',
        format: 'rsc',
    });
    assert.equal(response.headers.has('x-gredice-admin-page'), false);
    assert.equal(response.headers.has('x-gredice-admin-format'), false);
});

test('rejects spoofed metadata, actions, unknown paths and route handlers', async () => {
    for (const [path, method] of [
        ['/', 'GET'],
        ['/admin/sensors', 'POST'],
        ['/admin/unknown', 'GET'],
        ['/admin/inventory/1/printout', 'GET'],
    ]) {
        requestHeaders = adminPageHeaders(path, method, page('/admin/sensors'));
        assert.equal(readAdminPage(requestHeaders), undefined);
        await auth(['admin']);
    }
    requestHeaders = new Headers({
        'x-gredice-admin-page': '/admin/users/private-id',
        'x-gredice-admin-format': 'html',
    });
    await auth(['admin']);
    requestHeaders = page('/admin/sensors');
    await auth(['admin', 'member']);
    assert.equal(logs.length, 0);
});

test('auth emits only allowlisted access fields and keeps Next.js interrupts and errors intact', async () => {
    for (const [error, outcome, status] of [
        [null, 'allowed'],
        [new Error('Unauthorized: No token provided'), 'unauthenticated', 401],
        [new Error('Unauthorized'), 'forbidden', 403],
        [new Error('Account not found'), 'forbidden', 403],
        [new Error('private-error'), 'error'],
    ]) {
        failure = error;
        requestHeaders = page('/admin/users/private-id', true);
        logs.length = 0;
        flushes = 0;
        if (!error) assert.equal(await auth(['admin']), context);
        else
            await assert.rejects(auth(['admin']), (e) =>
                status
                    ? e.digest === `NEXT_HTTP_ERROR_FALLBACK;${status}`
                    : e === error,
            );
        assert.equal(logs.length, 1);
        assert.equal(flushes, 1);
        const [record] = logs;
        assert.equal(record.body, 'Admin page access');
        const id = record.attributes['request.id'];
        assert.match(id, /^[a-f0-9-]{36}$/);
        assert.deepEqual(record.attributes, {
            'posthog.log_type': 'admin_access',
            'auth.outcome': outcome,
            'http.route': '/admin/users/[userId]',
            'request.format': 'rsc',
            'request.id': id,
        });
        assert.ok(!JSON.stringify(record).includes('private'));
    }
});

async function PageWithLayouts() {
    await Promise.all([auth(['admin']), auth(['admin']), auth(['admin'])]);
    return null;
}

test('concurrent layout and page checks log once per render and correlate with Vercel', async () => {
    failure = null;
    logs.length = 0;
    for (const id of [
        'abc12-1700000000000-0123456789ab',
        'abc12-1700000000001-0123456789ac',
    ]) {
        requestHeaders = page('/admin/sensors', false, {
            'x-vercel-id': `fra1::iad1::${id}`,
        });
        const stream = await server.renderToReadableStream(
            React.createElement(PageWithLayouts),
        );
        await new Response(stream).text();
        const { attributes } = logs.at(-1);
        assert.equal(attributes['request.id'], id);
        assert.equal(attributes['request.format'], 'html');
        assert.equal(attributes['http.route'], '/admin/sensors');
    }
    assert.equal(logs.length, 2);
});

test('disabled or broken telemetry cannot grant or deny access', async () => {
    requestHeaders = page('/admin');
    logs.length = 0;
    for (const active of [false, true]) {
        enabled = active;
        exporterBroken = active;
        failure = null;
        assert.equal(await auth(['admin']), context);
        failure = new Error('Unauthorized');
        await assert.rejects(auth(['admin']), {
            digest: 'NEXT_HTTP_ERROR_FALLBACK;403',
        });
    }
    assert.equal(logs.length, 0);
});
