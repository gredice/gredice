import type { Request } from '@playwright/test';
import { expect, test } from './fixtures';

const hub = '/savjeti';
const label = 'Savjeti i planovi sadnje';
const title = 'Savjeti za vrt i planovi sadnje';

test.describe('garden advice hub', () => {
    test.setTimeout(60_000);

    test.describe('without JavaScript', () => {
        test.use({
            javaScriptEnabled: false,
            viewport: { width: 360, height: 800 },
        });
        test('initial HTML has canonical, grouped resources, navigation and return links', async ({
            page,
        }) => {
            const response = await page.goto(hub, {
                waitUntil: 'domcontentloaded',
            });
            expect(response?.status()).toBe(200);
            await expect(page).toHaveTitle(`${title} | Gredice`);
            await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
                'href',
                'https://www.gredice.com/savjeti',
            );
            const main = page.getByRole('main');
            await expect(main.locator('h1')).toHaveText(title);
            await expect(
                main.getByRole('img', { name: /Otvoreni planer/ }),
            ).toBeInViewport();
            await expect(
                main.locator('a[href="#planovi-za-malu-gredicu"]'),
            ).toBeVisible();
            await expect(main.locator('h3,h4,h5,h6')).toHaveCount(0);
            await expect(
                main.locator('nav[aria-label="Breadcrumb"]'),
            ).toContainText(label);
            const trail = JSON.parse(
                (await main
                    .locator('script[type="application/ld+json"]')
                    .textContent()) ?? '',
            );
            expect(trail['@type']).toBe('BreadcrumbList');
            expect(
                trail.itemListElement.map(
                    (item: { name: string }) => item.name,
                ),
            ).toEqual(['Naslovnica', label]);
            for (const heading of [
                'Što saditi sada',
                'Planovi za malu gredicu',
                'Uzgoj biljaka',
                'Kako funkcioniraju Gredice',
            ]) {
                await expect(
                    main.getByRole('heading', { name: heading, level: 2 }),
                ).toBeVisible();
            }
            for (const section of await main.locator('section').all()) {
                await expect(section.locator('a').first()).toBeVisible();
            }
            for (const href of [
                '/biljke?pregled=kalendar',
                '/vodic-za-prvu-gredicu',
                '/biljni-susjedi',
                '/biljke',
                '/bolesti',
                '/stetnici',
                '/sjetva',
                '/cjenik',
                '/dostava',
                '/podignuta-gredica',
            ]) {
                await expect(main.locator(`a[href="${href}"]`)).toBeVisible();
            }
            await expect(
                main.locator(
                    'a[href^="/novosti/sto-je-novo"],a[href^="/savjeti/"]',
                ),
            ).toHaveCount(0);
            await expect(
                page.locator('footer').getByRole('link', { name: label }),
            ).toHaveAttribute('href', hub);
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBe(360);
            for (const path of [
                '/',
                '/biljke',
                '/vodic-za-prvu-gredicu',
                '/biljni-susjedi',
            ]) {
                await page.goto(path, { waitUntil: 'domcontentloaded' });
                await expect(
                    main.locator('a[href="/savjeti"]').first(),
                ).toBeVisible();
                if (path !== '/')
                    await expect(
                        main.locator(
                            'nav[aria-label="Breadcrumb"] a[href="/savjeti"]',
                        ),
                    ).toBeVisible();
            }
        });
    });

    test('finishes both client navigation streams for Biljni susjedi', async ({
        page,
    }) => {
        await page.goto(hub);
        const root = page.locator('html');
        await expect(root).toHaveAttribute('data-public-environment', 'on');
        await root.evaluate((el) => {
            el.dataset.navigationProbe = 'advice';
        });

        const main = page.getByRole('main');
        const guide = '/biljni-susjedi';
        // A 200 and a rendered heading can both precede a late abort.
        const streams: Request[] = [];
        const record = (request: Request) => {
            const path = new URL(request.url()).pathname;
            if (request.headers().rsc && (path === hub || path === guide)) {
                streams.push(request);
            }
        };
        page.on('requestfinished', record);
        page.on('requestfailed', record);

        await main.locator(`a[href="${guide}"]`).press('Enter');
        await expect(main.locator('h1')).toHaveText('Biljni susjedi');
        await expect.poll(() => streams.length).toBe(1);
        await main
            .locator(`nav[aria-label="Breadcrumb"] a[href="${hub}"]`)
            .press('Enter');
        await expect(main.locator('h1')).toHaveText(title);
        await expect(root).toHaveAttribute('data-navigation-probe', 'advice');
        await expect.poll(() => streams.length).toBe(2);
        expect(
            streams.map((request) => ({
                path: new URL(request.url()).pathname,
                failure: request.failure(),
            })),
        ).toEqual([
            { path: guide, failure: null },
            { path: hub, failure: null },
        ]);
    });

    for (const width of [360, 768, 1280, 1536]) {
        test(`keyboard navigation into and out of a guide at ${width}px`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('/o-nama');
            await expect(page.locator('html')).toHaveAttribute(
                'data-public-environment',
                'on',
            );
            if (width < 768) {
                await page
                    .getByRole('button', { name: 'Otvori navigaciju' })
                    .press('Enter');
            }
            const nav =
                width < 768
                    ? page.getByRole('navigation', {
                          name: 'Glavna navigacija',
                      })
                    : page.locator('header');
            const entry = nav.getByRole('link', { name: label });
            await expect(entry).toBeVisible();
            await entry.press('Enter');
            await expect(page).toHaveURL(/\/savjeti$/u);
            const main = page.getByRole('main');
            await main
                .getByRole('link', { name: 'Planovi sadnje', exact: true })
                .press('Enter');
            await expect(page).toHaveURL(/\/savjeti#planovi-za-malu-gredicu$/u);
            const plans = main.getByRole('heading', {
                name: 'Planovi za malu gredicu',
            });
            await expect(plans).toBeInViewport({ ratio: 1 });
            await expect
                .poll(async () =>
                    plans.evaluate((heading) => {
                        const header = document.querySelector('header');
                        return (
                            heading.getBoundingClientRect().top >=
                            (header?.getBoundingClientRect().bottom ?? 0)
                        );
                    }),
                )
                .toBe(true);
            const guide = main.locator('a[href="/vodic-za-prvu-gredicu"]');
            await guide.focus();
            await page.keyboard.press('Tab');
            await expect(
                main.locator('a[href="/biljni-susjedi"]'),
            ).toBeFocused();
            await page.keyboard.press('Shift+Tab');
            await expect(guide).toBeFocused();
            await page.keyboard.press('Enter');
            await expect(page).toHaveURL(/\/vodic-za-prvu-gredicu$/u);
            await main
                .locator('nav[aria-label="Breadcrumb"] a[href="/savjeti"]')
                .press('Enter');
            await expect(main.locator('h1')).toHaveText(title);
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBe(width);
        });
    }
});

test.describe('companion planting guide', () => {
    test.use({ javaScriptEnabled: false });
    test.setTimeout(60_000);

    for (const width of [360, 1280]) {
        test(`biljni-susjedi shows the illustrated guide and direct plant links at ${width}px`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 800 });
            await page.goto('/biljni-susjedi', {
                waitUntil: 'domcontentloaded',
            });
            const main = page.getByRole('main');
            await expect(main.locator('h1')).toHaveText('Biljni susjedi');
            await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
                'href',
                'https://www.gredice.com/biljni-susjedi',
            );
            await expect(
                main.getByRole('img', { name: /Rajčica i bosiljak/ }),
            ).toBeInViewport();
            for (const name of [
                'Dobri susjedi',
                'Izbjegavati blizinu',
                'Neutralne kombinacije',
            ]) {
                await expect(
                    main.getByRole('heading', { name, level: 3 }),
                ).toBeVisible();
            }
            const plants = main.getByRole('navigation', {
                name: 'Susjedi po biljkama',
            });
            for (const slug of [
                'rajcica',
                'bosiljak',
                'mrkva',
                'luk',
                'komorac',
            ]) {
                await expect(
                    plants.locator(`a[href="/biljke/${slug}#biljni-susjedi"]`),
                ).toBeVisible();
            }
            await expect(
                main.getByRole('link', { name: 'Pregledaj biljke' }),
            ).toHaveAttribute('href', '/biljke');
            await expect(
                main.locator('a[href="/vodic-za-prvu-gredicu"]'),
            ).toBeVisible();
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBe(width);
        });
    }
});
