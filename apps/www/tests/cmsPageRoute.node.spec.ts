import assert from 'node:assert/strict';
import test from 'node:test';
import { companionPlantingCmsPage } from '../app/[...slug]/sourceCmsPages';
import { GET as ads } from '../app/ads.txt/route';
import { GET as appAds } from '../app/app-ads.txt/route';

test('unserved ad declarations return empty 404s without calling the API', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', () =>
        assert.fail('Unexpected fetch'),
    );
    for (const get of [ads, appAds]) {
        const response = get();
        assert.equal(response.status, 404);
        assert.equal(await response.text(), '');
    }
    assert.equal(fetch.mock.callCount(), 0);
});

test('CMS rendering and metadata use the same fallback, preview and error rules', async (t) => {
    let preview = false;
    t.mock.module('next/link', { exports: { default: 'a' } });
    t.mock.module('next/navigation', {
        exports: {
            notFound: () => {
                throw new Error('Page not found');
            },
        },
    });
    t.mock.module('next/headers', {
        exports: {
            draftMode: async () => ({ isEnabled: preview }),
            headers: async () => new Headers({ host: 'localhost' }),
        },
    });
    t.mock.module('@gredice/ui/Breadcrumbs', {
        exports: { Breadcrumbs: 'nav' },
    });
    t.mock.module('@gredice/ui/cms', {
        exports: {
            resolveFaqSections: (sections: unknown) => sections,
            SectionsView: 'div',
        },
    });
    t.mock.module('../components/shared/sectionsComponentRegistry', {
        exports: { sectionsComponentRegistry: {} },
    });
    const companionPlantingSections = {};
    const zagrebSections = {};
    const harvestSections = {};
    t.mock.module('../app/[...slug]/guides/sections', {
        exports: {
            guideSections: new Map([
                ['/biljni-susjedi', companionPlantingSections],
                ['/dostava-povrca-zagreb', zagrebSections],
                ['/kvaliteta-i-sigurnost-uroda', harvestSections],
            ]),
        },
    });
    t.mock.module('../lib/plants/getFaqData', {
        exports: { getFaqData: async () => [] },
    });

    let noIndex = false;
    let canonicalPath: string | undefined;
    let status = 404;
    const requests: Request[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (input: string, init: RequestInit) => {
            requests.push(new Request(input, init));
            if (!status) throw new Error('Offline');
            return Response.json(
                {
                    title: preview ? 'Preview' : 'Published',
                    slug: 'nested/guide-v2',
                    content: [],
                    noIndex,
                    canonicalPath,
                },
                { status },
            );
        },
    );
    const { default: render, generateMetadata } = await import(
        '../app/[...slug]/page'
    );
    const params = (...slug: string[]) => ({
        params: Promise.resolve({ slug }),
    });
    const source = params(companionPlantingCmsPage.slug);
    const path = params(' nested ', 'guide.v2');
    assert.deepEqual(await generateMetadata(params('mcp')), {});
    await assert.rejects(
        render(params('savjeti', 'primjer')),
        /Page not found/,
    );
    assert.equal(requests.length, 0);
    assert.deepEqual(await generateMetadata(path), {});
    await assert.rejects(render(path), /Page not found/);
    assert.equal(
        new URL(requests[0].url).pathname,
        '/api/directories/pages/nested/guide.v2',
    );

    for (status of [404, 500, 0]) {
        assert.equal(
            (await render(source)).props.children[2].props.componentsRegistry,
            companionPlantingSections,
        );
        assert.equal(
            (await generateMetadata(source)).title,
            companionPlantingCmsPage.metaTitle,
        );
    }
    status = 500;
    await assert.rejects(render(path), /CMS page lookup failed/);
    await assert.rejects(generateMetadata(path), /CMS page lookup failed/);
    status = 200;
    assert.equal((await generateMetadata(source)).title, 'Published');
    assert.equal(requests.at(-1)?.headers.has('x-preview-secret'), false);
    const guide = await render(source);
    assert.equal(
        guide.props.children[2].props.componentsRegistry,
        companionPlantingSections,
    );
    assert.notEqual(
        (await render(path)).props.children[2].props.componentsRegistry,
        companionPlantingSections,
    );
    assert.equal(guide.props.children[1].props.items[1].href, '/savjeti');
    assert.equal(guide.props.children.at(-1).props.href, '/savjeti');
    assert.equal(
        (await render(params('dostava-povrca-zagreb'))).props.children[2].props
            .componentsRegistry,
        zagrebSections,
    );
    assert.equal(
        (await render(params('kvaliteta-i-sigurnost-uroda'))).props.children[2]
            .props.componentsRegistry,
        harvestSections,
    );
    const renderZagreb = async () =>
        (await render(params('dostava-povrca-zagreb'))).props.children[0];
    assert.equal((await renderZagreb()).props.service, 'zagreb');
    noIndex = true;
    assert.equal((await render(source)).props.children[1], false);
    assert.equal(await renderZagreb(), false);
    noIndex = false;
    canonicalPath = '/dostava';
    assert.equal(await renderZagreb(), false);
    canonicalPath = undefined;
    preview = true;
    assert.equal(await renderZagreb(), false);
    assert.equal((await generateMetadata(path)).title, 'Preview');
    assert.ok(requests.at(-1)?.url.endsWith('?draft=1'));
    assert.ok(requests.at(-1)?.headers.has('x-preview-secret'));
});
