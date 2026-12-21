import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import {
    markdownContentType,
    preferredPageFormat,
    rewriteMarkdown,
} from '../src/pageNegotiation';

function page(
    path: string,
    headers: Record<string, string> = {},
    method = 'GET',
) {
    return new NextRequest(new URL(path, 'https://www.gredice.com'), {
        method,
        headers: { accept: 'text/markdown', ...headers },
    });
}

test('negotiation covers public URL families without claiming resources or private pages', () => {
    for (const path of [
        '/',
        '/biljke/rajcica',
        '/biljke/grasak/sorte/grasak-delikett',
        '/savjeti',
        '/radnje/sjetva',
        '/novosti/clanak',
        '/about',
        '/docs',
        '/dostava-povrca-zagreb',
    ]) {
        assert.equal(preferredPageFormat(page(path)), 'markdown', path);
    }
    for (const path of [
        '/api/v1/search',
        '/api/draft',
        '/.well-known/security.txt',
        '/robots.txt',
        '/sitemap.xml',
        '/llms.txt',
        '/manifest.json',
        '/favicon.ico',
        '/seo-fallback.png',
        '/assets/model.glb',
        '/ingest/e',
        '/novosti/api/revalidate',
        '/novosti/_next/image',
        '/novosti/ingest/e',
        '/biljke/rajcica/opengraph-image',
        '/trag/grupa/code',
        '/prijava',
        '/moji-prijedlozi',
        '/cjenik/cjenik.csv',
        '/cjenik/preuzimanje/1',
        '/%61pi/oauth-callback',
        '/docs%2Fapi',
        '/docs%5Capi',
        '/bad%',
    ]) {
        assert.equal(preferredPageFormat(page(path)), undefined, path);
    }
    const bypassHeaders: Record<string, string>[] = [
        { authorization: 'Bearer test' },
        { cookie: '__prerender_bypass=1' },
        { cookie: '__next_preview_data=1' },
        { rsc: '1' },
    ];
    for (const headers of bypassHeaders) {
        assert.equal(preferredPageFormat(page('/docs', headers)), undefined);
    }
    assert.equal(preferredPageFormat(page('/docs', {}, 'POST')), undefined);
});

test('rewrite destinations retain the delivery mode and discard query parameters', () => {
    const request = page('/docs?secret=1');
    const explicit = page('/docs.md?negotiated=1');
    assert.equal(
        rewriteMarkdown(request, 'negotiated').headers.get(
            'x-middleware-rewrite',
        ),
        'https://www.gredice.com/api/negotiated-markdown/docs',
    );
    assert.equal(
        rewriteMarkdown(explicit, 'explicit').headers.get(
            'x-middleware-rewrite',
        ),
        'https://www.gredice.com/api/public-markdown/docs',
    );
});

test('page logs record the final response separately from HTML selection without forwarding private headers', async (t) => {
    const records: Record<string, unknown>[] = [];
    const flush = t.mock.fn(async () => {});
    let enabled = true;
    t.mock.module('../lib/posthog-server.ts', {
        namedExports: {
            POSTHOG_SERVICE_NAME: 'gredice-www',
            isPostHogLoggingEnabled: () => enabled,
            getPostHogLogger: () => ({
                emit: ({
                    attributes,
                }: {
                    attributes: Record<string, unknown>;
                }) => records.push(attributes),
            }),
            flushPostHogLogs: flush,
        },
    });
    const { logPageFormat } = await import('../lib/pageFormatLog');
    const request = page('/docs?secret=value', {
        'user-agent': 'Claude-User (claude-code/2.1.353; private)',
        cookie: 'secret',
        referer: 'https://example.com/secret',
    });
    const response = new Response(null, {
        headers: { 'content-type': markdownContentType },
    });
    logPageFormat(request, '/docs', 'negotiated', response);
    assert.deepEqual(records[0], {
        'posthog.log_type': 'page_format',
        'server.address': 'www.gredice.com',
        'http.method': 'GET',
        'url.path': '/docs',
        'crawler.name': 'Claude Code',
        'page.delivery': 'negotiated',
        'page.format': 'text/markdown',
        'page.stage': 'response',
        'http.response.status_code': 200,
        'http.response.header.content-type': markdownContentType,
    });
    const bot = page(
        '/docs',
        { 'user-agent': 'Mozilla/5.0 (compatible; oai-searchbot/1.4)' },
        'HEAD',
    );
    logPageFormat(
        bot,
        '/docs',
        'explicit',
        new Response(null, { status: 404, headers: response.headers }),
    );
    assert.equal(records[1]['http.method'], 'HEAD');
    assert.equal(records[1]['crawler.name'], 'OAI-SearchBot');
    assert.equal(records[1]['page.delivery'], 'explicit');
    assert.equal(records[1]['http.response.status_code'], 404);
    logPageFormat(
        page('/docs', { 'user-agent': 'GPTBot', accept: '*/*' }),
        '/docs',
        'negotiated',
    );
    assert.equal(records[2]['page.stage'], 'selection');
    assert.equal(records[2]['page.format'], 'text/html');
    assert.equal(records[2]['http.response.status_code'], undefined);
    logPageFormat(
        page('/docs', {
            'user-agent': 'GrediceMarkdown/1.0 (Slackbot-compatible)',
        }),
        '/docs',
        'negotiated',
    );
    logPageFormat(
        page('/docs', { accept: 'text/html', 'user-agent': 'Mozilla/5.0' }),
        '/docs',
        'negotiated',
    );
    enabled = false;
    logPageFormat(request, '/docs', 'explicit', response);
    assert.equal(records.length, 3);
    assert.equal(flush.mock.callCount(), 3);
});
