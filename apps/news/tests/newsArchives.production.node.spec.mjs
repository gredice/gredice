import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, expect, webkit } from '@playwright/test';

const appDirectory = fileURLToPath(new URL('..', import.meta.url));
const nextCli = join(
    appDirectory,
    'node_modules',
    'next',
    'dist',
    'bin',
    'next',
);

const archives = [
    {
        description:
            'Blog objave i tjedni pregled novih mogućnosti, poboljšanja i promjena u Gredicama.',
        imageAlt: 'Novosti iz Gredica – blog objave i nove mogućnosti',
        imagePath: '/novosti/opengraph-image',
        path: '/novosti',
        publicUrl: 'https://www.gredice.com/novosti',
        title: 'Novosti iz Gredica',
    },
    {
        description:
            'Tjedni sažeci nadogradnji, poboljšanja i novih značajki u Gredicama, s poveznicama na svaku promjenu.',
        imageAlt: 'Što je novo u Gredicama – tjedni sažeci promjena',
        imagePath: '/novosti/sto-je-novo/opengraph-image',
        path: '/novosti/sto-je-novo',
        publicUrl: 'https://www.gredice.com/novosti/sto-je-novo',
        title: 'Što je novo u Gredicama',
    },
];

function delay(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function listen(server) {
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            server.off('error', reject);
            resolve();
        });
    });

    const address = server.address();
    assert.ok(address && typeof address === 'object');
    return address.port;
}

async function closeServer(server) {
    if (!server.listening) {
        return;
    }

    await new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) {
                reject(error);
                return;
            }
            resolve();
        });
    });
}

async function reservePort() {
    const server = createServer();
    const port = await listen(server);
    await closeServer(server);
    return port;
}

function startNextServer(port) {
    const child = spawn(process.execPath, [nextCli, 'start', '-p', `${port}`], {
        cwd: appDirectory,
        env: {
            ...process.env,
            GREDICE_API_HOST: 'http://127.0.0.1:9',
            NEXT_TELEMETRY_DISABLED: '1',
            VERCEL_ENV: 'development',
            GREDICE_NEWS_REVALIDATE_SECRET: 'news-production-test',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';

    for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding('utf8');
        stream.on('data', (chunk) => {
            output = `${output}${chunk}`.slice(-12_000);
        });
    }

    return { child, getOutput: () => output };
}

async function stopChild(child) {
    if (child.exitCode !== null || child.signalCode !== null) {
        return;
    }

    await new Promise((resolve) => {
        const forceStop = setTimeout(() => {
            child.kill('SIGKILL');
        }, 5_000);

        child.once('exit', () => {
            clearTimeout(forceStop);
            resolve();
        });
        child.kill('SIGTERM');
    });
}

async function waitForPage(url, nextServer) {
    const deadline = Date.now() + 30_000;
    let lastError;

    while (Date.now() < deadline) {
        if (nextServer.child.exitCode !== null) {
            throw new Error(
                `Next.js exited before becoming ready.\n${nextServer.getOutput()}`,
            );
        }

        try {
            const response = await fetch(url, {
                headers: { 'user-agent': 'Twitterbot' },
            });
            if (response.ok) {
                return await response.text();
            }
            lastError = new Error(
                `Unexpected readiness status ${response.status}`,
            );
        } catch (error) {
            lastError = error;
        }

        await delay(100);
    }

    throw new Error(
        `Next.js did not become ready: ${String(lastError)}\n${nextServer.getOutput()}`,
    );
}

function headMetadata(html) {
    const metadata = new Map();
    const tags = html.match(/<(?:link|meta)\s+[^>]*>/gu) ?? [];

    for (const tag of tags) {
        const attributes = new Map();
        for (const match of tag.matchAll(/([\w:-]+)="([^"]*)"/gu)) {
            attributes.set(match[1], match[2]);
        }

        const property = attributes.get('property') ?? attributes.get('name');
        if (property?.startsWith('og:') || property?.startsWith('twitter:')) {
            metadata.set(property, attributes.get('content'));
        }
        if (attributes.get('rel') === 'canonical') {
            metadata.set('canonical', attributes.get('href'));
        }
    }

    return metadata;
}

function assertArchiveMetadata(metadata, archive) {
    const publicImageUrl = `https://www.gredice.com${archive.imagePath}`;

    assert.equal(metadata.get('canonical'), archive.publicUrl);
    assert.equal(metadata.get('og:title'), archive.title);
    assert.equal(metadata.get('og:description'), archive.description);
    assert.equal(metadata.get('og:url'), archive.publicUrl);
    assert.equal(metadata.get('og:type'), 'website');
    assert.equal(metadata.get('og:image'), publicImageUrl);
    assert.equal(metadata.get('og:image:type'), 'image/png');
    assert.equal(metadata.get('og:image:width'), '1200');
    assert.equal(metadata.get('og:image:height'), '630');
    assert.equal(metadata.get('og:image:alt'), archive.imageAlt);
    assert.equal(metadata.get('twitter:card'), 'summary_large_image');
    assert.equal(metadata.get('twitter:title'), archive.title);
    assert.equal(metadata.get('twitter:description'), archive.description);
    assert.equal(metadata.get('twitter:image'), publicImageUrl);
    assert.equal(metadata.get('twitter:image:alt'), archive.imageAlt);
}

function pngDimensions(bytes) {
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    assert.deepEqual(bytes.subarray(0, pngSignature.length), pngSignature);

    return {
        height: bytes.readUInt32BE(20),
        width: bytes.readUInt32BE(16),
    };
}

describe('production news archive metadata', () => {
    it('rejects malformed News paths and keeps revalidation protected', async (t) => {
        const port = await reservePort();
        const server = startNextServer(port);
        t.after(() => stopChild(server.child));
        const base = `http://127.0.0.1:${port}/novosti`;
        await waitForPage(base, server);
        for (const path of ['/sto-je-novo%5C', '/a%5cb', '/api/bad-request']) {
            const response = await fetch(base + path, { redirect: 'manual' });
            assert.equal(response.status, 400, path);
            assert.equal(await response.text(), 'Bad Request');
        }
        const auth = await fetch(`${base}/api/revalidate?search=%5C`, {
            redirect: 'manual',
        });
        assert.equal(auth.status, 401);
    });

    it('renders distinct public metadata and 1200x630 PNG previews', {
        timeout: 60_000,
    }, async (testContext) => {
        const nextPort = await reservePort();
        const nextServer = startNextServer(nextPort);
        testContext.after(() => stopChild(nextServer.child));

        const origin = `http://127.0.0.1:${nextPort}`;
        const renderedMetadata = [];
        const imageHashes = [];

        for (const archive of archives) {
            const html = await waitForPage(
                `${origin}${archive.path}`,
                nextServer,
            );
            const metadata = headMetadata(html);
            assertArchiveMetadata(metadata, archive);
            renderedMetadata.push(metadata);

            const imageResponse = await fetch(`${origin}${archive.imagePath}`);
            assert.equal(imageResponse.status, 200);
            assert.equal(
                imageResponse.headers.get('content-type'),
                'image/png',
            );

            const imageBytes = Buffer.from(await imageResponse.arrayBuffer());
            assert.deepEqual(pngDimensions(imageBytes), {
                height: 630,
                width: 1200,
            });
            imageHashes.push(
                createHash('sha256').update(imageBytes).digest('hex'),
            );
        }

        assert.notEqual(
            renderedMetadata[0].get('og:url'),
            renderedMetadata[1].get('og:url'),
        );
        assert.notEqual(
            renderedMetadata[0].get('og:title'),
            renderedMetadata[1].get('og:title'),
        );
        assert.notEqual(
            renderedMetadata[0].get('og:image'),
            renderedMetadata[1].get('og:image'),
        );
        assert.notEqual(imageHashes[0], imageHashes[1]);

        const cached = await fetch(`${origin}/novosti`);
        assert.equal(cached.headers.get('x-nextjs-cache'), 'HIT');
        const html = await cached.text();
        console.info(
            JSON.stringify({
                rootHtmlBytes: Buffer.byteLength(html),
                rootCache: cached.headers.get('x-nextjs-cache'),
            }),
        );
        const categoryHref = /href="(\/novosti\?category=[^"]+)"/u.exec(
            html,
        )?.[1];
        if (categoryHref) {
            const filtered = await fetch(`${origin}${categoryHref}`);
            assert.equal(filtered.status, 200);
            const filteredHtml = await filtered.text();
            assert.match(filteredHtml, /aria-current="page"/u);
            assert.doesNotMatch(
                filteredHtml,
                /href="\/novosti\/sto-je-novo\/tjedan/u,
            );
            assert.equal(
                headMetadata(filteredHtml).get('canonical'),
                archives[0].publicUrl,
            );
        }
        for (const [query, destination] of [
            ['?category=does-not-exist', '/novosti/'],
            ['?tag=%20vrt%20', '/novosti/sto-je-novo?tag=vrt'],
            ['?type=changelog', '/novosti/sto-je-novo'],
            ['?type=blog', '/novosti/'],
        ]) {
            const response = await fetch(`${origin}/novosti${query}`, {
                redirect: 'manual',
            });
            assert.equal(response.status, 308, query);
            assert.equal(response.headers.get('location'), destination, query);
        }
        const directFilter = await fetch(`${origin}/novosti/archive-filter`, {
            redirect: 'manual',
        });
        assert.equal(directFilter.status, 308);
        assert.equal(directFilter.headers.get('location'), '/novosti');
        const unrelatedQuery = await fetch(
            `${origin}/novosti?utm_source=cache-test`,
        );
        assert.equal(unrelatedQuery.headers.get('x-nextjs-cache'), 'HIT');

        const revalidationUrl = `${origin}/novosti/api/revalidate`;
        assert.equal(
            (await fetch(revalidationUrl, { method: 'POST' })).status,
            401,
        );
        const post = (slugs) =>
            fetch(revalidationUrl, {
                method: 'POST',
                headers: {
                    authorization: 'Bearer news-production-test',
                    'content-type': 'application/json',
                },
                body: JSON.stringify({ slugs }),
            });
        assert.equal((await post(['admin'])).status, 400);
        assert.equal(
            (await post(Array.from({ length: 9 }, () => 'novosti/a'))).status,
            400,
        );
        assert.equal(
            (
                await fetch(revalidationUrl, {
                    method: 'POST',
                    headers: { authorization: 'Bearer news-production-test' },
                    body: 'x'.repeat(4097),
                })
            ).status,
            413,
        );

        const articlePath =
            /<a\b[^>]*href="(\/novosti\/(?!sto-je-novo|api|archive-filter|_next)[^"?]+)"/u.exec(
                html,
            )?.[1];
        assert.ok(
            articlePath,
            'Published article fixture required for cache freshness check',
        );
        console.info(JSON.stringify({ articlePath }));
        const articleBefore = await fetch(`${origin}${articlePath}`);
        assert.equal(articleBefore.status, 200);
        assert.match(
            articleBefore.headers.get('cache-control'),
            /s-maxage=86400\b/u,
        );
        const imageCache = async () => {
            const response = await fetch(
                `${origin}${articlePath}/opengraph-image`,
            );
            assert.equal(response.status, 200);
            assert.deepEqual(
                pngDimensions(Buffer.from(await response.arrayBuffer())),
                { width: 1200, height: 630 },
            );
            return response.headers.get('x-nextjs-cache');
        };
        await imageCache();
        assert.equal(await imageCache(), 'HIT');
        assert.equal(articleBefore.headers.get('x-nextjs-cache'), 'HIT');
        assert.equal(
            (await fetch(`${origin}/novosti/sto-je-novo`)).headers.get(
                'x-nextjs-cache',
            ),
            'HIT',
        );
        assert.equal((await post([articlePath.slice(1)])).status, 200);
        assert.equal(await imageCache(), 'MISS');
        assert.equal(await imageCache(), 'HIT');
        const refreshed = await fetch(`${origin}/novosti`);
        assert.equal(refreshed.status, 200);
        assert.equal(refreshed.headers.get('x-nextjs-cache'), 'MISS');
        const articleAfter = await fetch(`${origin}${articlePath}`);
        assert.equal(articleAfter.status, 200);
        assert.equal(articleAfter.headers.get('x-nextjs-cache'), 'MISS');
        // Long CMS slugs use this bounded tag-only target; route cache must expire too.
        assert.equal(
            (await fetch(`${origin}${articlePath}`)).headers.get(
                'x-nextjs-cache',
            ),
            'HIT',
        );
        const tagTarget = `tag:${createHash('sha256').update(articlePath.slice(1)).digest('base64url')}`;
        assert.equal((await post([tagTarget])).status, 200);
        assert.equal(await imageCache(), 'MISS');
        assert.equal(
            (await fetch(`${origin}${articlePath}`)).headers.get(
                'x-nextjs-cache',
            ),
            'MISS',
        );

        assert.equal(
            (await fetch(`${origin}/novosti/sto-je-novo`)).headers.get(
                'x-nextjs-cache',
            ),
            'MISS',
        );
        assert.equal(
            (await fetch(`${origin}/novosti`)).headers.get('x-nextjs-cache'),
            'MISS',
        );
        assert.equal(
            (await fetch(`${origin}/novosti`)).headers.get('x-nextjs-cache'),
            'HIT',
        );
    });
});

it('keeps archive, category and weekly navigation in the News document', {
    timeout: 45_000,
}, async (t) => {
    const engine =
        process.env.NEWS_TEST_BROWSER === 'webkit' ? webkit : chromium;
    const browser = await engine.launch();
    t.after(() => browser.close());
    const port = await reservePort();
    const server = startNextServer(port);
    t.after(() => stopChild(server.child));
    const origin = `http://127.0.0.1:${port}`;
    await waitForPage(`${origin}/novosti`, server);

    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const unexpected = [];
    const documents = [];

    // Keep absolute header links on the same origin as the app, as on WWW.
    // Only the local production server receives requests.
    await page.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const headers = request.headers();
        if (request.isNavigationRequest()) {
            documents.push(url.pathname);
            if (url.pathname === '/savjeti') {
                // Match the shared transition policy on the WWW document.
                return route.fulfill({
                    contentType: 'text/html',
                    body: '<!doctype html><style>@view-transition { navigation: auto; }</style><h1>Savjeti</h1>',
                });
            }
        }
        const newsPath =
            url.pathname === '/novosti' || url.pathname.startsWith('/novosti/');
        // Both filters reuse the archive, including on Back and Forward.
        if (
            headers.rsc &&
            (!newsPath ||
                url.searchParams.has('category') ||
                url.searchParams.has('tag'))
        ) {
            unexpected.push(request.url());
        }
        if (
            url.origin !== 'https://www.gredice.com' ||
            !newsPath ||
            url.pathname.startsWith('/novosti/api/') ||
            request.resourceType() === 'image'
        ) {
            return route.fulfill({ json: null });
        }
        const response = await route.fetch({
            url: origin + url.pathname + url.search,
        });
        const contentType = response.headers()['content-type'];
        if (
            headers.rsc &&
            (!response.ok() || !contentType?.includes('text/x-component'))
        ) {
            unexpected.push(request.url());
        }
        await route.fulfill({ response });
    });

    await page.goto(archives[0].publicUrl);
    await page.waitForSelector('html[data-public-environment=on]');
    const overview = page.getByRole('link', { name: 'Sve objave' });
    const weekly = page.getByRole('link', {
        name: 'Tjedni pregledi',
        exact: true,
    });
    const category = page.locator('main a[href*="?category="]').first();
    if (await category.count()) {
        const cards = page.locator('main article');
        const total = await cards.count();
        const count = Number(
            (await category.textContent())?.match(/\d+\s*$/u)?.[0],
        );
        assert.ok(count > 0);
        const checkFiltered = async () => {
            await expect(category).toHaveAttribute('aria-current', 'page');
            await expect(cards).toHaveCount(count);
            await expect(page.locator('main a[href*="/tjedan/"]')).toHaveCount(
                0,
            );
        };
        const checkOverview = async () => {
            await page.waitForURL(archives[0].publicUrl);
            await expect(overview).toHaveAttribute('aria-current', 'page');
            await expect(cards).toHaveCount(total);
        };
        await category.press('Enter');
        await page.waitForURL(/\?category=/u);
        await checkFiltered();
        // Reselecting the same category must not add another history entry.
        await category.click();
        await overview.click();
        await checkOverview();
        await page.goBack();
        await checkFiltered();
        await page.goBack();
        await checkOverview();
        await page.goForward();
        await checkFiltered();
        await page.goForward();
        await checkOverview();
    }
    await weekly.click();
    await page.waitForURL('**/novosti/sto-je-novo');
    await expect(page.locator('main h1')).toHaveText('Što je novo?');
    await expect(page.locator('main header img')).toHaveCount(1);
    const weeks = page.locator('main article a[href*="/tjedan/"]');
    await expect(weeks.first()).toBeVisible();
    const totalWeeks = await weeks.count();
    await expect(page.locator('main img[src*="opengraph-image"]')).toHaveCount(
        0,
    );
    const topic = page.locator('main a[href*="?tag="]').first();
    if (await topic.count()) {
        await topic.press('Enter');
        await page.waitForURL(/\?tag=/u);
        await expect(topic).toHaveAttribute('aria-current', 'page');
        await expect(weeks.first()).toBeVisible();
        await page.goBack();
        await page.waitForURL(archives[1].publicUrl);
        await expect(weeks).toHaveCount(totalWeeks);
        const more = page.getByRole('combobox', { name: 'Ostale teme' });
        if (await more.count()) {
            const [selected] = await more.selectOption({ index: 1 });
            await expect(more).toHaveValue(selected);
            await page.waitForURL(
                (url) => url.searchParams.get('tag') === selected,
            );
            await expect(weeks.first()).toBeVisible();
            await page.getByRole('link', { name: 'Sve', exact: true }).click();
            await page.waitForURL(archives[1].publicUrl);
            await expect(weeks).toHaveCount(totalWeeks);
        }
    }
    const nextReview =
        totalWeeks > 1 ? await weeks.nth(1).getAttribute('href') : null;
    const week = weeks.first();
    await week.hover();
    await week.click();
    await page.waitForURL('**/novosti/sto-je-novo/tjedan/*');
    await expect(page.locator('main article header img')).toHaveAttribute(
        'src',
        /WeeklyJournal/u,
    );
    await expect(page.locator('main img[src*="opengraph-image"]')).toHaveCount(
        0,
    );
    if (nextReview) {
        // Either the featured review of an empty week or the older review link.
        await page.locator(`main a[href="${nextReview}"]`).press('Enter');
        await page.waitForURL(new URL(nextReview, archives[1].publicUrl).href);
        await expect(page.locator('main h2 time').first()).toBeVisible();
        const update = page.locator('main ol a').first();
        const title = await update.locator('h3').textContent();
        await update.press('Enter');
        await page.waitForURL('**/novosti/sto-je-novo/*');
        await expect(page.locator('main h1')).toHaveText(title);
        await expect(page.locator('main article time')).toBeVisible();
        const review = page.locator('main article a[href*="/tjedan/"]');
        await expect(review).toHaveAttribute('href', nextReview);
        await review.press('Enter');
        await page.waitForURL(new URL(nextReview, archives[1].publicUrl).href);
    }
    await page.getByRole('link', { name: 'Svi tjedni pregledi' }).click();
    await page.waitForURL('**/novosti/sto-je-novo');
    for (const link of [
        overview,
        page
            .locator('header')
            .getByRole('link', { name: 'Novosti', exact: true }),
        page
            .locator('footer')
            .getByRole('link', { name: 'Novosti', exact: true }),
    ]) {
        await link.click();
        await page.waitForURL(archives[0].publicUrl);
        await weekly.click();
        await page.waitForURL(archives[1].publicUrl);
    }
    assert.deepEqual(documents, ['/novosti']);

    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page
        .locator('header')
        .getByRole('link', { name: /Savjeti/u })
        .click();
    await page.waitForURL('https://www.gredice.com/savjeti');
    await expect(page.locator('h1')).toHaveText('Savjeti');
    await page.unrouteAll({ behavior: 'wait' });
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
    assert.deepEqual(documents, ['/novosti', '/savjeti']);
});
