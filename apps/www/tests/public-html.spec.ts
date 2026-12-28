import { Buffer } from 'node:buffer';
import { devices, type Page } from '@playwright/test';
import { formatPrice } from '../lib/formatPrice';
import { installBlobImageFixtures } from './blob-network-fixtures';
import { expect, test } from './fixtures';

const warningBudget = 1_000_000;
const hardBudget = 1_800_000;

const markdownHeaders = { Accept: 'text/markdown' };

test('malformed paths stop before canonicalization, Markdown and News rewrites', async ({
    request,
}) => {
    for (const path of [
        '/biljke%5C',
        '/biljke%5c.md',
        '/novosti/sto-je-novo%5C',
        '/api/bad-request',
    ]) {
        const response = await request.get(path, {
            headers: markdownHeaders,
            maxRedirects: 0,
        });
        expect(response.status(), path).toBe(400);
        expect(await response.text()).toBe('Bad Request');
    }
    const valid = await request.get('/biljke?search=%5C', { maxRedirects: 0 });
    expect(valid.status()).toBe(200);
    expect(valid.headers()['content-type']).toContain('text/html');
});

test('public schema links the garden service and shows the same breadcrumbs in HTML', async ({
    request,
}) => {
    for (const [path, label] of [
        ['/', ''],
        ['/cjenik', 'Cjenik'],
        ['/dostava', 'Dostava'],
        ['/sjetva', 'Sjetva'],
        ['/podignuta-gredica', 'Podignuta gredica'],
        ['/biljke', 'Biljke'],
    ] as const) {
        const result = await request.get(path);
        expect(result.status()).toBe(200);
        const html = await result.text();
        const scripts = Array.from(
            html.matchAll(
                /<script[^>]+type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs,
            ),
            (m) => JSON.parse(m[1]),
        ).flat();
        const byType = (type: string) =>
            scripts.filter((entry) => entry['@type'] === type);
        const id = 'https://www.gredice.com/#organization';
        if (path === '/') {
            expect(byType('Organization')).toHaveLength(1);
            expect(byType('Organization')[0]['@id']).toBe(id);
            expect(byType('WebSite')).toHaveLength(1);
            expect(byType('WebSite')[0].publisher['@id']).toBe(id);
        } else {
            expect(byType('BreadcrumbList')).toHaveLength(1);
            expect(
                byType('BreadcrumbList')[0].itemListElement.at(-1).name,
            ).toBe(label);
            expect(html.replace(/<script\b[^>]*>.*?<\/script>/gs, '')).toMatch(
                />Naslovnica<\/a>/,
            );
        }
        if (path !== '/biljke') {
            expect(byType('Service')).toHaveLength(1);
            expect(byType('Service')[0].provider['@id']).toBe(id);
        }
    }
});

test('homepage negotiates Markdown and preserves HTML and its Next.js cache headers', async ({
    request,
}) => {
    const markdown = await request.get('/', { headers: markdownHeaders });
    expect(markdown.status()).toBe(200);
    expect(markdown.headers()['content-type']).toBe(
        'text/markdown; charset=utf-8',
    );
    expect(markdown.headers()['content-language']).toBe('hr');
    expect(markdown.headers()['cache-control']).toContain('no-store');
    expect(markdown.headers().vary).toMatch(/(?:^|,)\s*accept\s*(?:,|$)/i);
    expect(markdown.headers()['x-robots-tag']).toBeUndefined();
    const body = await markdown.text();
    expect(body).toMatch(/^# Tvoj vrt na pravom OPG-u\./u);
    expect(body).toContain('## Kako funkcionira');
    expect(body).toContain('bez potrebe za vlastitim zemljištem');
    expect(body).toContain('Plaćaš odabranu sadnju i naručene radnje.');
    expect(body).toMatch(
        /Prva podignuta gredica uključena je uz narudžbu najmanje 9 sadnji/u,
    );
    expect(body).toContain('Dodatnu gredicu kupuješ suncokretima');
    expect(body).toContain('https://www.gredice.com/cjenik/cjenik.csv');
    expect(body).toContain('Dostava na adrese u Gradu Zagrebu');
    expect(body).toContain('(https://vrt.gredice.com)');

    const html = await request.get('/', { headers: { Accept: 'text/html' } });
    expect(html.status()).toBe(200);
    expect(html.headers()['content-type']).toMatch(/^text\/html\b/);
    expect(html.headers()['cache-control']).toContain('no-store');
    expect(html.headers().vary.toLowerCase().split(/,\s*/)).toEqual(
        expect.arrayContaining([
            'rsc',
            'next-router-state-tree',
            'next-router-prefetch',
            'next-router-segment-prefetch',
        ]),
    );
    const htmlBody = await html.text();
    expect(htmlBody).toMatch(/<main\b/u);
    const plantingAmount = body.match(
        /^- Jedna sadnja od (\d+,\d{2} €), ovisno o kulturi i sorti/mu,
    );
    if (
        htmlBody.includes('id="landing-pricing-title"') &&
        htmlBody.includes('po sadnji, ovisno o sorti')
    ) {
        expect(plantingAmount).not.toBeNull();
        expect(htmlBody).toContain(plantingAmount?.[1]);
    }

    const alternateLink = '</index.md>; rel="alternate"; type="text/markdown"';
    expect(html.headers().link).toContain(alternateLink);
    const alternate = await request.get('/index.md');
    expect(alternate.status()).toBe(200);
    expect(alternate.headers()['content-type']).toBe(
        markdown.headers()['content-type'],
    );
    expect(alternate.headers().link).toBe(
        '<https://www.gredice.com/>; rel="canonical"',
    );
    expect(alternate.headers()['x-robots-tag']).toBe('noindex');
    expect(await alternate.text()).toBe(body);

    for (const path of ['/', '/index.md']) {
        const head = await request.head(path, { headers: markdownHeaders });
        expect(head.status()).toBe(200);
        expect(head.headers()['content-type']).toBe(
            markdown.headers()['content-type'],
        );
        expect(await head.text()).toBe('');
    }
});

test('planting and delivery facts agree on the public pages', async ({
    request,
}) => {
    for (const route of [
        '/',
        '/sjetva',
        '/cjenik',
        '/biljke',
        '/biljke/rajcica',
        '/podignuta-gredica',
        '/dostava',
    ]) {
        const response = await request.get(route);
        expect(response.status(), route).toBe(200);
        const markup = (await response.text()).replace(
            /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu,
            '',
        );
        const text = markup.replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' ');
        expect(text, route).not.toMatch(
            /Nepoznato\s*€|po posađenoj biljci|sjetva se naplaćuje po biljci/iu,
        );
        if (route === '/cjenik' || route === '/dostava') {
            expect(text).toContain('Grada Zagreba');
            expect(text).toContain('Gredice HQ');
            expect(text).toContain('0,20 €');
            expect(text).toContain('100 km');
        }
        if (route === '/sjetva') {
            expect(text).toContain(
                'Ponovna sjetva na istoj gredici ne produljuje pogodnost',
            );
            expect(text).not.toContain('uz svaku sjetvu');
        }
        if (route === '/cjenik' || route === '/sjetva') {
            expect(text).toMatch(/Plaćaš po sadnji/iu);
        }
    }
});

test('raised-bed and price-list HTML explain the first bed and extra beds', async ({
    request,
}) => {
    for (const path of ['/podignuta-gredica', '/cjenik']) {
        const response = await request.get(path);
        expect(response.status()).toBe(200);
        const body = await response.text();
        expect(body).toContain('Cijena postavljanja gredice');
        expect(body).toMatch(
            /Prva podignuta gredica uključena je uz narudžbu najmanje 9 sadnji/u,
        );
        expect(body).toMatch(
            /Dodatnu gredicu kupuješ suncokretima.+naruči najmanje 9 sadnji/u,
        );
    }
});

for (const [accept, contentType] of [
    ['text/markdown, text/html, */*', 'text/markdown'],
    ['text/html;q=0.5, text/markdown;q=0.9', 'text/markdown'],
    ['text/html;q=0, */*;q=0.7', 'text/markdown'],
    ['text/markdown; charset="UTF-8"', 'text/markdown'],
    ['text/html;q=0.9, text/markdown;q=0.5', 'text/html'],
    ['text/markdown;q=0.4, text/*;q=0.8', 'text/html'],
    ['text/markdown;q=0, */*', 'text/html'],
    ['*/*', 'text/html'],
    [
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'text/html',
    ],
]) {
    test(`homepage serves ${contentType} for Accept: ${accept}`, async ({
        request,
    }) => {
        const response = await request.get('/', {
            headers: { Accept: accept },
        });
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type'].split(';')[0]).toBe(
            contentType,
        );
        if (contentType === 'text/markdown') {
            expect(response.headers().vary).toMatch(
                /(?:^|,)\s*accept\s*(?:,|$)/i,
            );
        }
    });
}

test('homepage returns 406 when no offered representation is acceptable', async ({
    request,
}) => {
    for (const accept of ['application/pdf', 'text/*;q=0, */*;q=0.8']) {
        const response = await request.get('/', {
            headers: { Accept: accept },
        });
        expect(response.status()).toBe(406);
        expect(response.headers().vary).toMatch(/(?:^|,)\s*accept\s*(?:,|$)/i);
        expect(await response.text()).toContain('text/html, text/markdown');
    }
    const head = await request.head('/', {
        headers: { Accept: 'application/pdf' },
    });
    expect(head.status()).toBe(406);
    expect(await head.text()).toBe('');
});

test('homepage keeps Next.js client navigation in the Flight protocol', async ({
    request,
}) => {
    const flight = await request.get('/', {
        headers: { ...markdownHeaders, RSC: '1' },
    });
    expect(flight.status()).toBe(200);
    expect(flight.headers()['content-type']).toMatch(/^text\/x-component\b/);
    expect(flight.headers().vary).toMatch(/\brsc\b/i);
});

function findJsonLd(html: string, type: string) {
    for (const [, serialized] of html.matchAll(
        /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gu,
    )) {
        const data = JSON.parse(serialized);
        if (data['@type'] === type) {
            return data;
        }
    }

    return undefined;
}

for (const path of [
    '/missing-page-404-contract-test/nested',
    '/biljke/missing-page-404-contract-test',
]) {
    test(`${path} serves a real 404 in HTML and Markdown`, async ({
        request,
    }) => {
        const markdown = await request.get(path, { headers: markdownHeaders });
        expect(markdown.status()).toBe(404);
        expect(markdown.headers()['content-type']).toMatch(/^text\/markdown\b/);
        expect(markdown.headers().vary).toMatch(/(?:^|,)\s*accept\s*(?:,|$)/i);
        const body = await markdown.text();
        expect(body).toMatch(/^# 404\b/);
        expect(body).toContain('(https://www.gredice.com/sitemap.xml)');
        expect(body).toContain('(https://www.gredice.com/llms.txt)');

        const html = await request.get(path, {
            headers: { Accept: 'text/html, text/markdown;q=0' },
        });
        expect(html.status()).toBe(404);
        expect(html.headers()['content-type']).toMatch(/^text\/html\b/);
    });
}

test('Markdown negotiation preserves canonical redirects and machine-readable resources', async ({
    request,
}) => {
    for (const [path, destination] of [
        ['/blokovi/kamene-polustube', '/blokovi/kutne-kamene-stube'],
        ['/biljke?pregled=popis', '/biljke'],
        ['/sto-je-novo', '/novosti/sto-je-novo'],
        ['/?tag=biljke', '/novosti/sto-je-novo?tag=biljke'],
    ]) {
        const response = await request.get(path, {
            headers: markdownHeaders,
            maxRedirects: 0,
        });
        expect(response.status(), path).toBe(308);
        expect(new URL(response.headers().location, response.url()).href).toBe(
            new URL(destination, response.url()).href,
        );
    }
    for (const path of [
        '/llms.txt',
        '/robots.txt',
        '/sitemap.xml',
        '/openapi.json',
    ]) {
        const resource = await request.get(path, { headers: markdownHeaders });
        expect(resource.status(), path).toBe(200);
        expect(resource.headers()['content-type'], path).not.toContain(
            'text/markdown',
        );
    }
    // A catalogue without a published price snapshot returns the native 503.
    const csv = await request.get('/cjenik/cjenik.csv');
    const download = await request.get('/cjenik/cjenik.csv', {
        headers: markdownHeaders,
    });
    expect([200, 503]).toContain(csv.status());
    expect(download.status()).toBe(csv.status());
    expect(download.headers()['content-type']).toBe(
        csv.headers()['content-type'],
    );
    expect(await download.body()).toEqual(await csv.body());

    const redirect = await request.get('/.well-known/llms.txt', {
        headers: markdownHeaders,
        maxRedirects: 0,
    });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toBe('/llms.txt');
});

for (const [path, title, content] of [
    [
        '/docs',
        'Gredice API dokumentacija',
        '[OpenAPI specifikacija](https://www.gredice.com/openapi.json)',
    ],
    [
        '/docs/api-versioning',
        'Verzije i podrška za Gredice API',
        '## Namjena API-ja',
    ],
    [
        '/dostava-povrca-zagreb',
        'Dostava svježeg povrća u Zagrebu',
        'https://www.gredice.com/dostava',
    ],
    [
        '/blokovi/kutne-kamene-stube',
        'Kutne kamene stube',
        'stubišta pod pravim kutom',
    ],
]) {
    test(`${path} negotiates the same Markdown as its explicit URL`, async ({
        request,
    }) => {
        const response = await request.get(`${path}?utm_source=test`, {
            headers: markdownHeaders,
        });
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toBe(
            'text/markdown; charset=utf-8',
        );
        expect(response.headers().vary).toMatch(/(?:^|,)\s*accept\s*(?:,|$)/i);
        expect(response.headers()['cache-control']).toContain('no-store');
        expect(response.headers()['x-robots-tag']).toBeUndefined();
        expect(response.headers().link).toBe(
            `<https://www.gredice.com${path}>; rel="canonical"`,
        );

        const markdown = await request.get(`${path}.md`, {
            headers: { Accept: 'text/html' },
        });
        expect(markdown.status()).toBe(200);
        expect(markdown.headers()['content-type']).toBe(
            'text/markdown; charset=utf-8',
        );
        expect(markdown.headers().link).toBe(
            `<https://www.gredice.com${path}>; rel="canonical"`,
        );
        expect(markdown.headers()['x-robots-tag']).toBe('noindex');
        const body = await markdown.text();
        expect(await response.text()).toBe(body);
        expect(body.split('\n')[0]).toBe(`# ${title}`);
        expect(body).toContain(content);
        expect(body).not.toMatch(
            /<script\b|<main\b|Preskoči na glavni sadržaj/u,
        );
    });
}

test('public page negotiation respects preferences, GET, HEAD and Flight', async ({
    request,
}) => {
    for (const [accept, expected] of [
        ['text/html;q=0.4, text/markdown', 'text/markdown'],
        ['text/markdown;q=0, */*', 'text/html'],
        ['*/*', 'text/html'],
        ['text/html, text/markdown', 'text/html'],
        ['text/markdown, text/html', 'text/markdown'],
    ]) {
        const response = await request.get('/docs', {
            headers: { Accept: accept },
        });
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toContain(expected);
        if (expected === 'text/html') {
            // Next sets its own Flight cache keys when it renders an App Page.
            expect(response.headers().vary).toMatch(/\brsc\b/i);
            expect(await response.text()).toMatch(/<main\b/u);
        } else {
            expect(response.headers().vary).toMatch(
                /(?:^|,)\s*accept\s*(?:,|$)/i,
            );
            expect(response.headers()['cache-control']).toContain('no-store');
            expect(response.headers()['x-robots-tag']).toBeUndefined();
        }
    }
    const head = await request.head('/biljke/rajcica', {
        headers: markdownHeaders,
    });
    expect(head.status()).toBe(200);
    expect(head.headers()['content-type']).toContain('text/markdown');
    expect(await head.text()).toBe('');
    const unsupported = await request.head('/docs', {
        headers: { Accept: 'application/pdf' },
    });
    expect(unsupported.status()).toBe(406);
    expect(unsupported.headers().vary).toMatch(/(?:^|,)\s*accept\s*(?:,|$)/i);
    expect(await unsupported.text()).toBe('');
    const flight = await request.get('/docs', {
        headers: { ...markdownHeaders, RSC: '1' },
    });
    expect(flight.headers()['content-type']).toContain('text/x-component');
    const authenticated = await request.get('/docs', {
        headers: { ...markdownHeaders, Authorization: 'Bearer example' },
    });
    expect(authenticated.headers()['content-type']).toContain('text/html');
});

test('Markdown page twins support HEAD and preserve canonical redirects', async ({
    request,
}) => {
    const head = await request.head('/docs.md');
    expect(head.status()).toBe(200);
    expect(head.headers()['content-type']).toBe('text/markdown; charset=utf-8');
    expect(head.headers().link).toBe(
        '<https://www.gredice.com/docs>; rel="canonical"',
    );
    expect(await head.text()).toBe('');

    const markdown = await request.get('/blokovi/kamene-polustube.md', {
        maxRedirects: 0,
    });
    expect(markdown.status()).toBe(308);
    expect(markdown.headers().location).toBe('/blokovi/kutne-kamene-stube.md');
});

test('Markdown page twins return 404 for missing pages and non-content routes', async ({
    request,
}) => {
    for (const path of [
        '/missing-page-404-contract-test/nested.md',
        '/openapi.json.md',
        '/trag/grupa/test.md',
    ]) {
        const markdown = await request.get(path);
        expect(markdown.status()).toBe(404);
        expect(markdown.headers()['content-type']).toBe(
            'text/markdown; charset=utf-8',
        );
        expect(await markdown.text()).toMatch(/^# 404\b/u);
    }
});

test.describe('catalogue images', () => {
    // Serve only the remote catalogue photos from a fixture. Local covers must
    // be decoded by the real Next optimizer, including its source allowlist.
    test.beforeEach(async ({ page }) => {
        await page.route(
            (url) =>
                url.pathname === '/_next/image' &&
                url.searchParams
                    .get('url')
                    ?.startsWith('https://cdn.gredice.com/') === true,
            (route) =>
                route.fulfill({ path: 'public/assets/plants/placeholder.png' }),
        );
    });

    test('operation cards use fixed local variants and cache only the current cover version', async ({
        page,
        request,
    }) => {
        await page.goto('/radnje', { waitUntil: 'domcontentloaded' });
        const cover = page
            .locator('a[href^="/radnje/"] img[src*="operation-icons"]')
            .first();
        await expect(cover).toHaveAttribute('width', '72');
        await expect(cover).toHaveAttribute('height', '72');
        await expect(cover).toHaveAttribute('srcset', /^[^,]+ 1x, [^,]+ 2x$/u);

        const optimized = new URL(
            await cover.evaluate((img: HTMLImageElement) => img.src),
        );
        const source = optimized.searchParams.get('url') ?? '';
        expect(source).toMatch(
            /^\/assets\/operation-icons\/(?:illustrated\/)?[\w-]+\.webp\?v=[0-9a-f]{16}$/u,
        );
        expect(optimized.searchParams.get('w')).toBe('256');
        await cover.scrollIntoViewIfNeeded();
        await cover.evaluate((img: HTMLImageElement) => img.decode());

        const current = await request.head(source);
        expect(current.status()).toBe(200);
        expect(current.headers()['cache-control']).toContain('max-age=2678400');
        const bare = source.split('?')[0];
        for (const path of [bare, `${bare}?v=outdated`]) {
            const response = await request.head(path);
            expect(response.status()).toBe(200);
            expect(response.headers()['cache-control'] ?? '').not.toContain(
                'immutable',
            );
        }
    });

    test.describe('high-density screens', () => {
        test.use({ deviceScaleFactor: 2 });

        for (const [path, width] of [
            ['/sjeme', 390],
            ['/sjeme/brendovi', 1440],
        ] as const) {
            test(`${path} picks a card-sized variant at ${width}px`, async ({
                page,
            }) => {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(path, { waitUntil: 'domcontentloaded' });
                const image = page
                    .locator(
                        '.public-content-card-view-transition img[src*="entity-attributes"]',
                    )
                    .first();
                await image.scrollIntoViewIfNeeded();
                const current = await image.evaluate(
                    async (img: HTMLImageElement) => {
                        await img.decode();
                        return img.currentSrc;
                    },
                );
                expect(new URL(current).searchParams.get('w')).toBe('384');
            });
        }
    });
});

test('sunflower offers match the packages in the initial HTML', async ({
    page,
}) => {
    const response = await page.goto('/suncokreti');
    expect(response?.status()).toBe(200);
    const product = findJsonLd((await response?.text()) ?? '', 'Product');
    const packages = page.getByRole('region', { name: 'Paketi suncokreta' });
    const packageNames = await packages
        .getByRole('heading', { level: 3 })
        .allTextContents();
    if (packageNames.length === 0) {
        expect(product).toBeUndefined();
        return;
    }

    expect(product).toBeDefined();
    const offer = product.offers;
    const offers = offer['@type'] === 'AggregateOffer' ? offer.offers : [offer];
    expect(offers.map((offer: { name: string }) => offer.name)).toEqual(
        packageNames,
    );
    const format = new Intl.NumberFormat('hr-HR', {
        style: 'currency',
        currency: 'EUR',
    });
    for (const entry of offers) {
        expect(entry).toMatchObject({
            '@type': 'Offer',
            priceCurrency: 'EUR',
            availability: expect.stringMatching(
                /^https:\/\/schema\.org\/(InStock|LimitedAvailability)$/u,
            ),
        });
        await expect(
            packages
                .getByText(format.format(entry.price), { exact: true })
                .first(),
        ).toBeVisible();
    }
    if (packageNames.length > 1) {
        const prices = offers.map((offer: { price: number }) => offer.price);
        expect(offer).toMatchObject({
            '@type': 'AggregateOffer',
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: packageNames.length,
            priceCurrency: 'EUR',
        });
    }
});

for (const device of ['Desktop Chrome', 'Pixel 7']) {
    for (const path of [
        '/',
        '/biljke',
        '/biljke?pregled=kalendar',
        '/biljke/rastika',
    ]) {
        test(`${device} ${path} preserves crawlable content within the HTML budget`, async ({
            browser,
            baseURL,
        }, testInfo) => {
            test.setTimeout(60_000);
            const context = await browser.newContext({
                ...devices[device],
                javaScriptEnabled: false,
                serviceWorkers: 'block',
            });
            const verifyBlobRequests = await installBlobImageFixtures(context);
            const page = await context.newPage();
            try {
                const response = await page.goto(`${baseURL}${path}`);
                expect(response?.status()).toBe(200);
                const html = (await response?.text()) ?? '';
                const bytes = Buffer.byteLength(html, 'utf8');
                const patterns = {
                    title: /<title/u,
                    canonical: /<link[^>]*rel="canonical"/u,
                    h1: /<h1/u,
                    main: /<main/u,
                    serializedData: /self\.__next_f\.push/u,
                };
                const positions = Object.fromEntries(
                    Object.entries(patterns).map(([name, pattern]) => {
                        const match = pattern.exec(html);
                        return [
                            name,
                            match
                                ? Buffer.byteLength(html.slice(0, match.index))
                                : null,
                        ];
                    }),
                );
                const inlineScriptBytes = [
                    ...html.matchAll(
                        /<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gu,
                    ),
                ].reduce((sum, match) => sum + Buffer.byteLength(match[1]), 0);
                const report = {
                    path,
                    device,
                    bytes,
                    inlineScriptBytes,
                    positions,
                };
                await testInfo.attach('uncompressed-html', {
                    body: JSON.stringify(report, null, 2),
                    contentType: 'application/json',
                });
                if (bytes > warningBudget)
                    console.warn('Public HTML warning budget exceeded', report);
                expect(bytes).toBeLessThanOrEqual(hardBudget);
                for (const position of Object.values(positions)) {
                    expect(position).not.toBeNull();
                    expect(position).toBeLessThan(hardBudget);
                }
                await expect(page).toHaveTitle(/Gredice/u);
                await expect(
                    page.locator('link[rel="canonical"]'),
                ).toHaveAttribute(
                    'href',
                    `https://www.gredice.com${path === '/' ? '' : path.split('?')[0]}`,
                );
                await expect(page.locator('main h1')).toBeVisible();
                if (path === '/') {
                    const organizationId =
                        'https://www.gredice.com/#organization';
                    expect(findJsonLd(html, 'Organization')).toMatchObject({
                        '@context': 'https://schema.org',
                        '@id': organizationId,
                        name: 'Gredice d.o.o.',
                        url: 'https://www.gredice.com/',
                        address: {
                            '@type': 'PostalAddress',
                            streetAddress: 'Ulica Julija Knifera 3',
                            postalCode: '10000',
                            addressLocality: 'Zagreb',
                            addressCountry: 'HR',
                        },
                        contactPoint: {
                            '@type': 'ContactPoint',
                            contactType: 'customer complaints',
                            email: 'kontakt@gredice.com',
                            telephone: '+385993447418',
                            url: 'https://www.gredice.com/kontakt#pisani-prigovor',
                        },
                    });
                    expect(
                        findJsonLd(html, 'SoftwareApplication'),
                    ).toMatchObject({
                        name: 'Gredice',
                        description: expect.stringMatching(/\S/u),
                        url: 'https://www.gredice.com/',
                        publisher: { '@id': organizationId },
                        offers: {
                            '@type': 'Offer',
                            url: 'https://vrt.gredice.com',
                            price: 0,
                            priceCurrency: 'EUR',
                        },
                    });
                } else if (path === '/biljke/rastika') {
                    await expect(page.locator('main h1')).toHaveText('Raštika');
                    const product = findJsonLd(html, 'Product');
                    const sowingOffer = page.locator('#ponuda-sijanja');
                    expect(product).toMatchObject({
                        name: 'Raštika',
                        offers: {
                            priceSpecification: {
                                '@type': 'UnitPriceSpecification',
                                referenceQuantity: {
                                    value: 1,
                                    unitText: 'sadnja',
                                },
                            },
                            '@type': 'Offer',
                            priceCurrency: 'EUR',
                            availability: (await sowingOffer
                                .getByText('Trenutačno nije dostupna za sjetvu')
                                .isVisible())
                                ? 'https://schema.org/OutOfStock'
                                : 'https://schema.org/InStock',
                        },
                    });
                    await expect(sowingOffer).toContainText(
                        formatPrice(Number(product.offers.price)),
                    );
                    await expect(sowingOffer).toContainText(
                        'Cijena jedne sadnje',
                    );
                    expect(product.offers.priceSpecification.price).toBe(
                        product.offers.price,
                    );
                    await expect(
                        page.getByText('Razmak u aplikaciji', {
                            exact: true,
                        }),
                    ).toBeVisible();
                    await expect(
                        page.getByText(
                            /Razmak na gredici ovisi o sorti i načinu uzgoja/u,
                        ),
                    ).toBeVisible();
                    await expect(
                        page.getByRole('heading', {
                            name: 'Broj biljaka po polju',
                            exact: true,
                        }),
                    ).toHaveCount(1);
                    for (const heading of ['Sijanje', 'Rast', 'Berba']) {
                        await expect(
                            page.getByRole('heading', {
                                name: heading,
                                exact: true,
                            }),
                        ).toBeVisible();
                    }
                    await expect(
                        page.getByRole('tab', { name: 'Kalendar sijanja' }),
                    ).toHaveAttribute('aria-selected', 'true');
                } else if (path.startsWith('/biljke')) {
                    await expect(
                        page.getByRole('heading', {
                            name: 'Biljke',
                            exact: true,
                        }),
                    ).toBeVisible();
                    expect(
                        await page.locator('main a[href^="/biljke/"]').count(),
                    ).toBeGreaterThan(10);
                    if (path === '/biljke') {
                        await expect(
                            page
                                .locator(
                                    '.plant-card-facts [title^="Broj biljaka po polju "]',
                                )
                                .first(),
                        ).toBeVisible();
                        const items = await page
                            .locator('script[type="application/ld+json"]')
                            .evaluateAll((scripts) =>
                                scripts.flatMap((script) => {
                                    const data = JSON.parse(
                                        script.textContent ?? '{}',
                                    );
                                    return data['@type'] === 'ItemList'
                                        ? data.itemListElement
                                        : [];
                                }),
                            );
                        expect(items.length).toBeGreaterThan(10);
                        for (const entry of items) {
                            const href = new URL(entry.item.url).pathname;
                            await expect(
                                page.locator(`main a[href="${href}"]`).first(),
                            ).toBeVisible();
                        }
                        await expect(
                            page
                                .locator('main')
                                .getByText(
                                    /^(Vrijeme za sijanje|Sadnja sada)$/u,
                                )
                                .first(),
                        ).toBeAttached();
                        // Cards plant straight into the Garden without nesting
                        // controls inside the card link.
                        await expect(
                            page
                                .locator(
                                    'main a[href^="https://vrt.gredice.com/?sijanje="]',
                                )
                                .first(),
                        ).toBeVisible();
                        expect(
                            await page
                                .locator(
                                    'main a[href^="/biljke/"] :is(a, button)',
                                )
                                .count(),
                        ).toBe(0);
                    }
                } else {
                    const main = page.getByRole('main');
                    await expect(
                        main.getByRole('heading', { level: 1 }),
                    ).toHaveCount(1);
                    await expect(
                        main.getByRole('heading', { level: 1 }),
                    ).toHaveText(
                        'Tvoj vrt na pravom OPG-u. Nit oro, nit kopo.',
                    );

                    // Measure the initial response with script and style payloads removed.
                    const markup = html.replace(
                        /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu,
                        '',
                    );
                    const text = await page.evaluate((source) => {
                        const document = new DOMParser().parseFromString(
                            source.replace(/<[^>]+>/gu, ' '),
                            'text/html',
                        );
                        return (document.body.textContent ?? '')
                            .replace(/\s+/gu, ' ')
                            .trim();
                    }, markup);
                    expect(text.length / markup.length).toBeGreaterThanOrEqual(
                        0.05,
                    );

                    const mainMarkup = markup.match(
                        /<main\b[^>]*>[\s\S]*?<\/main>/iu,
                    )?.[0];
                    expect(mainMarkup).toBeTruthy();
                    const headingLevels = [
                        ...(mainMarkup?.matchAll(/<h([1-6])\b/giu) ?? []),
                    ].map(([, level]) => Number(level));
                    expect(headingLevels[0]).toBe(1);
                    for (
                        let index = 1;
                        index < headingLevels.length;
                        index += 1
                    ) {
                        expect(headingLevels[index]).toBeLessThanOrEqual(
                            headingLevels[index - 1] + 1,
                        );
                    }
                    // biome-ignore lint/performance/useDomNodeTextContent: Count only text visible with JavaScript disabled.
                    const mainText = (await main.innerText())
                        .replace(/\s+/gu, ' ')
                        .trim();
                    expect(mainText.length).toBeGreaterThanOrEqual(500);
                    for (const text of [
                        'Kako funkcionira',
                        'Klikneš',
                        'Mi sadimo',
                        'Ti uživaš',
                        'Sve biljke',
                    ]) {
                        await expect(
                            page.getByText(text, { exact: true }).first(),
                        ).toBeVisible();
                    }
                    await expect(
                        page.locator('main a[href^="/biljke/"]').first(),
                    ).toBeVisible();
                    await expect(
                        page.locator('main a[href^="/vrtovi/"]').first(),
                    ).toBeAttached();
                }
            } finally {
                try {
                    await verifyBlobRequests();
                } finally {
                    await context.close();
                }
            }
        });
    }
}

test('archive search, month filter and calendar switching retain the same plant', async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.goto('/biljke');
    const search = page.locator('#plant-search');
    await search.fill('paradajz');
    await expect(page.getByText('Poznato i kao: Paradajz')).toBeVisible();
    await search.fill('volovsko');
    await expect(page.getByText(/Sorta: .*Volovsko/iu)).toBeVisible();
    await page.getByRole('tab', { name: 'Kalendar' }).click();
    await expect(page).toHaveURL(/pregled=kalendar/u);
    await expect(
        page.locator('main a[href="/biljke/rajcica"]').first(),
    ).toBeVisible();
    await search.fill('');
    const april = page.getByRole('button', { name: /^Travanj/u });
    await april.click();
    await expect(april).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/mjesec=4/u);
    await expect(
        page.getByRole('button', { name: 'Ukloni filter: Sijanje u travnju' }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Popis' }).click();
    await expect(page).toHaveURL(/mjesec=4/u);
    await expect(april).toHaveAttribute('aria-pressed', 'true');
    await search.fill('zzzz-no-plant');
    await expect(page.getByText('Nema biljaka za ovaj odabir.')).toBeVisible();
});

test.describe('developer documentation', () => {
    test.use({ javaScriptEnabled: false });

    test('homepage links to the API documentation, MCP server and GitHub organization', async ({
        page,
    }) => {
        await page.goto('/');
        const footer = page.locator('.site-footer');
        await expect(
            footer.getByRole('link', { name: 'API dokumentacija' }),
        ).toHaveAttribute('href', '/docs');
        await expect(
            footer.getByRole('link', { name: 'Gredice MCP server' }),
        ).toHaveAttribute('href', '/mcp');
        await expect(
            footer.getByRole('link', { name: 'GitHub', exact: true }),
        ).toHaveAttribute('href', 'https://github.com/gredice');
    });

    test('MCP page identifies the canonical Gredice MCP server', async ({
        page,
    }) => {
        await page.goto('/mcp');
        await expect(page).toHaveTitle('Gredice MCP server');
        await expect(
            page.getByRole('heading', { level: 1, name: 'Gredice MCP server' }),
        ).toBeVisible();
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            'href',
            'https://www.gredice.com/mcp',
        );
        await expect(
            page.getByRole('link', { name: 'Otvori MCP adresu' }),
        ).toHaveAttribute('href', 'https://api.gredice.com/api/mcp');
        await expect(
            page.getByRole('link', { name: 'Gredice API dokumentacija' }),
        ).toHaveAttribute('href', '/docs');
        await page.getByText('Primjer za Codex CLI', { exact: true }).click();
        await expect(
            page.locator('pre').filter({ hasText: '[mcp_servers.gredice]' }),
        ).toContainText('bearer_token_env_var = "GREDICE_MCP_TOKEN"');
    });

    test('Gredice API quickstart is readable without JavaScript', async ({
        page,
    }) => {
        await page.goto('/docs');
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
            'Gredice API dokumentacija',
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            'href',
            'https://www.gredice.com/docs',
        );
        await expect(
            page.getByRole('link', { name: 'Isprobaj pretragu za rajčicu' }),
        ).toHaveAttribute('href', '/api/v1/search?q=raj%C4%8Dica&limit=1');
        await expect(
            page.getByRole('link', { name: 'OpenAPI specifikacija' }),
        ).toHaveAttribute('href', '/openapi.json');

        const versionPolicy = page.getByRole('link', {
            name: 'Pravila o verzijama i podršci',
        });
        await expect(versionPolicy).toHaveAttribute(
            'href',
            '/docs/api-versioning',
        );
        await versionPolicy.click();
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
            'Verzije i podrška za Gredice API',
        );
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            'href',
            'https://www.gredice.com/docs/api-versioning',
        );
        await expect(page.getByText('Sunset', { exact: true })).toBeVisible();
    });
});

const mcpTokenEndpoint = '**/api/gredice/api/mcp/tokens';

async function mockSignedInMcpUser(page: Page, isTemporary = false) {
    await page.route('**/api/gredice/api/auth/current-claims**', (route) =>
        route.fulfill({
            json: {
                id: 'mcp-test-user',
                userName: 'vrtlar',
                role: 'user',
                isTemporary,
            },
        }),
    );
}

for (const visitor of ['anonymous', 'temporary']) {
    test(`MCP token creation opens sign-in for a ${visitor} visitor`, async ({
        page,
    }) => {
        if (visitor === 'temporary') await mockSignedInMcpUser(page, true);

        let tokenRequests = 0;
        await page.route(mcpTokenEndpoint, (route) => {
            tokenRequests += 1;
            return route.fulfill({ status: 401 });
        });
        await page.route('**/api/gredice/api/auth/last-login', (route) =>
            route.fulfill({ json: { provider: null } }),
        );

        await page.goto('/mcp');
        await page
            .getByRole('button', { name: 'Prijavi se za MCP token' })
            .click();
        await expect(
            page.getByRole('dialog', { name: 'Prijava' }),
        ).toBeVisible();
        expect(tokenRequests).toBe(0);
    });
}

test('MCP token stays out of the page and expires after it is copied', async ({
    context,
    page,
}) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.install();
    await mockSignedInMcpUser(page);
    const token = 'synthetic-personal-mcp-token';
    await page.route(mcpTokenEndpoint, (route) => {
        expect(route.request().method()).toBe('POST');
        expect(route.request().postDataJSON()).toEqual({});
        return route.fulfill({
            status: 201,
            json: {
                token,
                expiresAt: new Date(Date.now() + 60_000).toISOString(),
                scope: 'mcp:read',
            },
        });
    });

    await page.goto('/mcp');
    const panel = page.getByRole('region', { name: 'Pristup svojem vrtu' });
    await panel.getByRole('button', { name: 'Izradi MCP token' }).click();
    await expect(panel.getByText('Token vrijedi do')).toBeVisible();
    expect(await page.content()).not.toContain(token);
    const browserStorage = await page.evaluate(() =>
        JSON.stringify([location.href, localStorage, sessionStorage]),
    );
    expect(browserStorage).not.toContain(token);
    await panel.getByRole('button', { name: 'Kopiraj token' }).click();
    await expect(panel.getByRole('status')).toContainText('Token je kopiran.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        token,
    );

    await page.clock.fastForward(61_000);
    await expect(panel.getByRole('status')).toContainText('Token je istekao.');
    await expect(
        panel.getByRole('button', { name: 'Kopiraj token' }),
    ).toHaveCount(0);
    await expect(
        panel.getByRole('button', { name: 'Izradi MCP token' }),
    ).toBeEnabled();
});

test('MCP token creation reports the account error without displaying the response', async ({
    page,
}) => {
    await mockSignedInMcpUser(page);
    await page.route(mcpTokenEndpoint, (route) =>
        route.fulfill({ status: 403, json: { error: 'API error details' } }),
    );

    await page.goto('/mcp');
    const panel = page.getByRole('region', { name: 'Pristup svojem vrtu' });
    const create = panel.getByRole('button', { name: 'Izradi MCP token' });
    await create.click();
    await expect(panel.getByRole('status')).toContainText(
        'Token nije dostupan za ovaj račun.',
    );
    await expect(panel.getByText('API error details')).toHaveCount(0);
    await expect(create).toBeEnabled();
});
