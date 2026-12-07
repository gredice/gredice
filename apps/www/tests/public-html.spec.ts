import { Buffer } from 'node:buffer';
import { devices } from '@playwright/test';
import { formatPrice } from '../lib/formatPrice';
import { installBlobImageFixtures } from './blob-network-fixtures';
import { expect, test } from './fixtures';

const warningBudget = 1_000_000;
const hardBudget = 1_800_000;

const markdownHeaders = { Accept: 'text/markdown' };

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
        expect(markdown.headers().vary).toMatch(/\baccept\b/i);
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

test('Markdown requests preserve published CMS pages and redirects', async ({
    request,
}) => {
    const page = await request.get('/dostava-povrca-zagreb', {
        headers: markdownHeaders,
    });
    expect(page.status()).toBe(200);
    expect(page.headers()['content-type']).toMatch(/^text\/html\b/);

    const redirect = await request.get('/.well-known/llms.txt', {
        headers: markdownHeaders,
        maxRedirects: 0,
    });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toBe('/llms.txt');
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
                    expect(
                        findJsonLd(html, 'SoftwareApplication'),
                    ).toMatchObject({
                        name: 'Gredice',
                        description: expect.stringMatching(/\S/u),
                        url: 'https://www.gredice.com/',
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
                            '@type': 'Offer',
                            priceCurrency: 'EUR',
                            availability: (await sowingOffer
                                .getByText('Trenutno nije dostupna za sjetvu')
                                .isVisible())
                                ? 'https://schema.org/OutOfStock'
                                : 'https://schema.org/InStock',
                        },
                    });
                    await expect(sowingOffer).toContainText(
                        formatPrice(Number(product.offers.price)),
                    );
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
                                .getByText('Vrijeme za sijanje', {
                                    exact: true,
                                })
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
        ).toHaveAttribute('href', 'https://api.gredice.com/');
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
    });
});
