import assert from 'node:assert/strict';
import test from 'node:test';
import { companionPlantingCmsPage } from '../app/[...slug]/sourceCmsPages';

test('CMS OG checks public visibility before reusing versioned pixels', async (t) => {
    const keys: string[][] = [];
    let renders = 0;
    t.mock.module('next/cache', {
        exports: {
            unstable_cache: (
                render: (...args: unknown[]) => Promise<string>,
                parts: string[],
            ) => {
                keys.push(parts);
                const entries = new Map<string, string>();
                return async (...args: unknown[]) => {
                    const key = JSON.stringify(args);
                    const hit = entries.get(key);
                    if (hit) return hit;
                    const image = await render(...args);
                    entries.set(key, image);
                    return image;
                };
            },
        },
    });
    t.mock.module('@gredice/ui/cms', {
        exports: {
            CmsOgImage: 'div',
            cmsOgImageSize: { width: 1200, height: 630 },
        },
    });
    t.mock.module('next/og', {
        exports: {
            ImageResponse: class extends Response {
                constructor(element: { props: { title: string } }) {
                    super(element.props.title);
                    renders++;
                }
            },
        },
    });
    const page = { title: 'Published', updatedAt: '2026-10-10T00:00:00Z' };
    let visible = true;
    const requests: Request[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (input: string, init: RequestInit) => {
            requests.push(new Request(input, init));
            return visible
                ? Response.json(page)
                : new Response(null, { status: 404 });
        },
    );
    const { GET } = await import('../app/api/og/cms/[...slug]/route');
    const card = async (slug: string) => {
        const response = await GET(
            new Request(`https://www.gredice.com/api/og/cms/${slug}?draft=1`, {
                headers: { 'x-preview-secret': 'private' },
            }),
            { params: Promise.resolve({ slug: [slug] }) },
        );
        assert.equal(response.headers.get('Content-Type'), 'image/png');
        assert.equal(
            response.headers.get('Cache-Control'),
            'public, max-age=0, must-revalidate',
        );
        return response.text();
    };
    assert.deepEqual(keys, [['cms-og-card-v2']]);
    const slug = companionPlantingCmsPage.slug;
    assert.equal(await card(slug), 'Published');
    assert.equal(await card(slug), 'Published');
    assert.equal(renders, 1);
    assert.equal(requests.length, 2);
    page.updatedAt = '2026-10-11T00:00:00Z';
    assert.equal(await card(slug), 'Published');
    assert.equal(renders, 2);
    page.title = 'Edited';
    assert.equal(await card(slug), 'Edited');
    visible = false;
    assert.equal(await card(slug), companionPlantingCmsPage.title);
    assert.equal(await card('missing'), 'Gredice');
    assert.equal(await card('also-missing'), 'Gredice');
    assert.equal(renders, 5);
    for (const request of requests) {
        assert.equal(new URL(request.url).search, '');
        assert.ok(!request.headers.has('x-preview-secret'));
    }
});
