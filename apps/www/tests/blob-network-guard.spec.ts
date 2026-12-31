import { installBlobImageFixtures } from './blob-network-fixtures';
import { expect, test } from './fixtures';

const blobImage = 'https://ci-fixture.public.blob.vercel-storage.com/photo.jpg';

test('isolated browsers preserve online and explicit offline behavior', async ({
    context,
    page,
}) => {
    test.skip(
        process.env.GREDICE_CI_NETWORK_ISOLATION !== '1',
        'Requires the Linux CI namespace.',
    );
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
    await context.setOffline(true);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await context.setOffline(false);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true);
});

test('Blob images load from local fixtures in every page of the context', async ({
    context,
    page,
}) => {
    for (const target of [page, await context.newPage()]) {
        await target.setContent(`<img src="${blobImage}" alt="Test photo">`);
        await expect
            .poll(() =>
                target
                    .locator('img')
                    .evaluate((image: HTMLImageElement) => image.naturalWidth),
            )
            .toBeGreaterThan(0);
    }
});

test('isolated browsers use image fixtures only for known remote optimizer sources', async ({
    browser,
}) => {
    test.skip(
        process.env.GREDICE_CI_NETWORK_ISOLATION !== '1',
        'CI fixtures only.',
    );
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const endpoint = 'http://127.0.0.1/_next/image';
    await context.route(`${endpoint}**`, (route) =>
        route.fulfill({ contentType: 'text/plain', body: 'real optimizer' }),
    );
    const verify = await installBlobImageFixtures(context);
    try {
        const page = await context.newPage();
        for (const [source, contentType] of [
            [blobImage, 'image/png'],
            ['https://cdn.gredice.com/test.jpg', 'image/png'],
            [
                'https://www.gredice.com/assets/blocks/Tree.webp?v=1',
                'image/webp',
            ],
            ['/assets/blocks/Tree.webp', 'text/plain'],
            ['https://cdn.gredice.com.example/test.jpg', 'text/plain'],
        ]) {
            const response = await page.goto(
                `${endpoint}?url=${encodeURIComponent(source)}&w=256&q=75`,
            );
            expect(response?.headers()['content-type'], source).toBe(
                contentType,
            );
        }
        await verify();
    } finally {
        await context.close();
    }
});

test('unexpected Blob data requests fail with a fixture instruction', async ({
    browser,
}) => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const verify = await installBlobImageFixtures(context);
    try {
        const page = await context.newPage();
        await expect(
            page.goto(
                'https://ci-fixture.public.blob.vercel-storage.com/export.json',
            ),
        ).rejects.toThrow();
        await expect(verify()).rejects.toThrow('Use a local fixture');
    } finally {
        await context.close();
    }
});

test('CI DNS backstop blocks contexts that bypass the image fixtures', async ({
    browser,
}) => {
    test.skip(
        process.env.GREDICE_CI_BLOB_FIXTURES !== '1',
        'CI DNS guard is opt-in.',
    );
    const context = await browser.newContext();
    try {
        const page = await context.newPage();
        await expect(page.goto(blobImage)).rejects.toThrow(
            /ERR_NAME_NOT_RESOLVED/,
        );
    } finally {
        await context.close();
    }
});
