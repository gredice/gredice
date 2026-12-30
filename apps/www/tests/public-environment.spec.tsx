import AxeBuilder from '@axe-core/playwright';
import { PublicChromeProvider, PublicFooter } from '@gredice/ui/PublicChrome';
import type { Page } from '@playwright/test';
import { expect, test } from './component-fixtures';
import '../app/globals.css';
import { PublicEnvironmentHarness } from './PublicEnvironmentHarness';

test.afterEach(async ({ page }) => {
    // Let in-flight image responses finish before Playwright closes the page.
    await page.unrouteAll({ behavior: 'wait' });
});

async function mockPublicEnvironmentRequests(page: Page, debug = true) {
    // Keep Next's image component in both the full suite and focused CT run.
    // Vite serves the real assets but has no Next image optimizer endpoint.
    await page.route('**/_next/image?**', async (route) => {
        const requestUrl = new URL(route.request().url());
        const source = requestUrl.searchParams.get('url');
        if (!source?.startsWith('/assets/footer-')) {
            await route.continue();
            return;
        }
        const response = await route.fetch({
            url: new URL(source, requestUrl.origin).toString(),
        });
        await route.fulfill({ response });
    });
    await page.route('**/api/auth/current-claims', async (route) => {
        await route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
    });
    await page.route('**/api/public-environment/debug', async (route) => {
        await route.fulfill({ status: 200, json: { enabled: debug } });
    });
    await page.route('**/api/data/weather/sky', async (route) => {
        await route.fulfill({
            status: 200,
            json: {
                cloudy: 0.1,
                foggy: 0,
                rainy: 0,
                snowy: 0,
                thundery: 0,
            },
        });
    });
}

test('keeps the sky on and applies deterministic debug conditions', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page);
    await page.evaluate(() => {
        localStorage.setItem('gredice-public-environment-enabled', 'false');
    });
    await mount(<PublicEnvironmentHarness />);

    await expect(
        page.getByRole('switch', { name: 'Ambijentalna pozadina' }),
    ).toHaveCount(0);
    await expect(page.getByTestId('public-environment-backdrop')).toBeVisible();
    const stars = page.locator('.public-environment-stars');
    await expect(stars).toHaveAttribute('height', '100%');
    await expect(stars).toHaveAttribute('width', '100%');
    const starPattern = page.locator('.public-environment-stars pattern');
    await expect(starPattern).toHaveAttribute('width', '1280');
    await expect(starPattern).toHaveAttribute('height', '896');
    await expect(page.locator('html')).toHaveAttribute(
        'data-public-environment',
        'on',
    );

    await page.getByText('Debug prikaza').click();
    await page.getByLabel('Fiksiraj vrijeme').check();
    await page.getByLabel('Vrijeme dana').fill('1380');
    await expect(page.locator('output')).toHaveText('23:00');
    await expect(page.locator('html')).toHaveClass(/dark/u);
    await expect
        .poll(() =>
            page
                .locator('html')
                .evaluate((root) => root.style.getPropertyValue('--baseHue')),
        )
        .toBe('218');

    await page.getByLabel('Vremenski uvjeti').selectOption('storm');
    await expect
        .poll(() =>
            page
                .locator('.public-environment-storm')
                .evaluate((element) => getComputedStyle(element).opacity),
        )
        .toBe('0.34');

    await expect
        .poll(() =>
            page
                .locator('html')
                .evaluate((root) =>
                    root.style.getPropertyValue('--environmentHue'),
                ),
        )
        .toBe('208');
});

test('settles the clouds once instead of drifting endlessly', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page);
    await mount(<PublicEnvironmentHarness />);

    const clouds = page.locator('.public-environment-clouds');
    await expect(clouds).toHaveCSS(
        'animation-name',
        'public-environment-drift',
    );
    await expect(clouds).toHaveCSS('animation-iteration-count', '1');
    await expect
        .poll(() =>
            clouds.evaluate(
                (element) =>
                    element
                        .getAnimations()
                        .filter(
                            (animation) => animation.playState === 'running',
                        ).length,
            ),
        )
        .toBe(0);
    await expect(page.locator('.public-environment-rain')).toHaveCSS(
        'animation-iteration-count',
        'infinite',
    );
});

test('restores document ambience styles when the provider unmounts', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page);
    await page.evaluate(() => {
        const root = document.documentElement;
        root.style.setProperty('--baseHue', '50');
        root.style.setProperty('--environmentHue', '60');
        root.dataset.publicEnvironment = 'before';
    });

    const component = await mount(<PublicEnvironmentHarness />);
    await expect(page.locator('html')).toHaveAttribute(
        'data-public-environment',
        'on',
    );
    await component.unmount();

    await expect(page.locator('html')).toHaveAttribute(
        'data-public-environment',
        'before',
    );
    expect(
        await page.locator('html').evaluate((root) => ({
            baseHue: root.style.getPropertyValue('--baseHue'),
            environmentHue: root.style.getPropertyValue('--environmentHue'),
            sky: root.style.getPropertyValue('--public-environment-sky'),
        })),
    ).toEqual({ baseHue: '50', environmentHue: '60', sky: '' });
});

test('removes a restored sky when the provider unmounts', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page);
    // Mirror the inline script, which paints before the provider mounts.
    await page.evaluate(() => {
        const root = document.documentElement;
        root.style.setProperty('--baseHue', '202');
        root.style.setProperty('--environmentHue', '202');
        root.style.setProperty(
            '--public-environment-sky',
            'linear-gradient(180deg, rgb(86 165 218) 0%, rgb(142 204 235) 32%, rgb(220 235 231) 72%, rgb(246 235 205) 100%)',
        );
        root.dataset.publicEnvironment = 'on';
        root.dataset.publicEnvironmentRestored = '';
    });

    const component = await mount(<PublicEnvironmentHarness />);
    await expect(page.locator('html')).not.toHaveAttribute(
        'data-public-environment-restored',
    );
    await component.unmount();

    await expect(page.locator('html')).not.toHaveAttribute(
        'data-public-environment',
    );
    expect(
        await page.locator('html').evaluate((root) => ({
            baseHue: root.style.getPropertyValue('--baseHue'),
            sky: root.style.getPropertyValue('--public-environment-sky'),
        })),
    ).toEqual({ baseHue: '', sky: '' });
});

test('stores the live sky for the next full page load', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page, false);
    await mount(<PublicEnvironmentHarness />);

    const storedPaint = () =>
        page.evaluate(() =>
            localStorage.getItem('gredice-public-environment-paint'),
        );
    await expect.poll(storedPaint).toContain('"cloudy":0.1');
    const rootSky = await page
        .locator('html')
        .evaluate((root) =>
            root.style.getPropertyValue('--public-environment-sky'),
        );
    expect(rootSky).toMatch(/^linear-gradient\(180deg, rgb\(/u);
    expect(await storedPaint()).toContain(JSON.stringify(rootSky));
});

test('backs off expired sky responses and stores the next fresh one', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page, false);
    await page.clock.install();
    let requests = 0;
    await page.route('**/api/data/weather/sky', async (route) => {
        requests++;
        await route.fulfill({
            json: {
                cloudy: 0.1,
                foggy: 0,
                rainy: 0,
                snowy: 0,
                thundery: 0,
                validUntil: new Date(
                    Date.now() + (requests === 1 ? -60_000 : 600_000),
                ).toISOString(),
            },
        });
    });

    const response = page.waitForResponse('**/api/data/weather/sky');
    await mount(<PublicEnvironmentHarness />);
    await (await response).finished();
    const storedPaint = () =>
        page.evaluate(() =>
            localStorage.getItem('gredice-public-environment-paint'),
        );
    await page.clock.fastForward(10_000);
    expect(await storedPaint()).toBeNull();
    expect(requests).toBe(1);

    await page.clock.fastForward(5 * 60_000);
    await expect.poll(storedPaint).toContain('"cloudy":0.1');
    expect(requests).toBe(2);
});

test('does not refresh the stored sky when weather fails', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page, false);
    await page.route('**/api/data/weather/sky', async (route) => {
        await route.fulfill({ status: 503, json: { error: 'Unavailable' } });
    });
    const storedPaint = JSON.stringify({
        at: Date.now() - 60_000,
        contrastBoost: 0.03,
        sky: 'linear-gradient(180deg, rgb(86 165 218) 0%, rgb(142 204 235) 32%, rgb(220 235 231) 72%, rgb(246 235 205) 100%)',
        themeHue: 202,
        weather: { cloudy: 0, foggy: 0, rainy: 0.8, snowy: 0, thundery: 0 },
    });
    await page.evaluate((paint) => {
        localStorage.setItem('gredice-public-environment-paint', paint);
    }, storedPaint);

    const weatherResponse = page.waitForResponse('**/api/data/weather/sky');
    await mount(<PublicEnvironmentHarness />);
    await weatherResponse;
    // Let React commit the settled weather query before reading storage.
    await page.evaluate(
        () =>
            new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
    );

    expect(
        await page.evaluate(() =>
            localStorage.getItem('gredice-public-environment-paint'),
        ),
    ).toBe(storedPaint);
});

test('keeps the stored weather until live weather loads', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page, false);
    await page.route('**/api/data/weather/sky', async (route) => {
        // Hold live weather back while the restored sky is checked.
        await new Promise((resolve) => setTimeout(resolve, 3000));
        await route.fulfill({
            status: 200,
            json: { cloudy: 0, foggy: 0, rainy: 0, snowy: 0, thundery: 0 },
        });
    });
    await page.evaluate(() => {
        localStorage.setItem(
            'gredice-public-environment-paint',
            JSON.stringify({
                at: Date.now(),
                contrastBoost: 0.03,
                sky: 'linear-gradient(180deg, rgb(86 165 218) 0%, rgb(142 204 235) 32%, rgb(220 235 231) 72%, rgb(246 235 205) 100%)',
                themeHue: 202,
                weather: {
                    cloudy: 0.5,
                    foggy: 0,
                    rainy: 0,
                    snowy: 0,
                    thundery: 0,
                },
            }),
        );
    });
    await mount(<PublicEnvironmentHarness />);

    await expect(page.locator('.public-environment-clouds')).toHaveCSS(
        'opacity',
        '0.38',
    );
});

test('fits the debug controls on mobile', async ({ mount, page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await mockPublicEnvironmentRequests(page);
    await mount(<PublicEnvironmentHarness />);

    await page.getByText('Debug prikaza').click();

    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
    ).toBe(true);
    await expect(page.getByLabel('Vremenski uvjeti')).toBeVisible();
});

test('keeps debug controls above the footer social links', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page);
    await mount(
        <PublicChromeProvider>
            <PublicFooter />
        </PublicChromeProvider>,
    );

    const footer = page.locator('footer');
    const debugControls = footer.getByText('Debug prikaza');
    const instagram = footer.getByLabel('Instagram', { exact: true });
    await expect(debugControls).toBeVisible();
    await expect(footer.getByRole('switch')).toHaveCount(0);
    await expect(instagram).toBeVisible();

    const controlsBox = await debugControls.boundingBox();
    const instagramBox = await instagram.boundingBox();
    expect(controlsBox).not.toBeNull();
    expect(instagramBox).not.toBeNull();

    if (!controlsBox || !instagramBox) {
        throw new Error('Footer controls must have measurable bounds');
    }

    expect(controlsBox.y).toBeLessThan(instagramBox.y);
});

test('shows no ambience controls in the public footer', async ({
    mount,
    page,
}) => {
    await mockPublicEnvironmentRequests(page, false);
    await mount(
        <PublicChromeProvider>
            <PublicFooter />
        </PublicChromeProvider>,
    );

    await expect(page.getByTestId('public-environment-backdrop')).toBeVisible();
    await expect(page.locator('footer').getByText('Ambijent vrta')).toHaveCount(
        0,
    );
    await expect(page.locator('footer').getByText('Debug prikaza')).toHaveCount(
        0,
    );
    await expect(page.locator('footer').getByLabel('Instagram')).toBeVisible();
});

for (const width of [360, 768, 1280]) {
    test(`footer garden follows all ambient phases at ${width}px`, async ({
        mount,
        page,
    }, testInfo) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width, height: 900 });
        await page.clock.setFixedTime(new Date('2026-08-24T11:00:00Z'));
        await mockPublicEnvironmentRequests(page);
        await mount(
            <PublicChromeProvider>
                <PublicFooter />
            </PublicChromeProvider>,
        );

        const landscape = page.getByTestId('public-footer-landscape');
        const image = landscape.locator('img');
        await expect(landscape).toHaveAttribute('data-footer-phase', 'day');
        await expect(image).toHaveAttribute('alt', '');
        await expect(image).toHaveAttribute('loading', 'lazy');
        await expect(landscape).toHaveAttribute('aria-hidden', 'true');
        const initialHeight = (await landscape.boundingBox())?.height;

        await page.getByText('Debug prikaza').click();
        await page.getByLabel('Fiksiraj vrijeme').check();

        for (const { minutes, phase } of [
            { minutes: 360, phase: 'sunrise' },
            { minutes: 780, phase: 'day' },
            { minutes: 1200, phase: 'sunset' },
            { minutes: 1380, phase: 'night' },
        ]) {
            await page.getByLabel('Vrijeme dana').fill(String(minutes));
            await expect(landscape).toHaveAttribute('data-footer-phase', phase);
            await expect(image).toHaveAttribute(
                'src',
                new RegExp(`footer-${phase}`),
            );
            await landscape.scrollIntoViewIfNeeded();
            await expect
                .poll(() =>
                    image.evaluate(
                        (element: HTMLImageElement) =>
                            element.complete && element.naturalWidth > 0,
                    ),
                )
                .toBe(true);
            expect((await landscape.boundingBox())?.height).toBe(initialHeight);
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBeLessThanOrEqual(width);
            await landscape.screenshot({
                path: testInfo.outputPath(`${phase}.png`),
            });
        }

        await expect
            .poll(() =>
                page.evaluate(
                    () =>
                        document
                            .getAnimations()
                            .filter(
                                (animation) =>
                                    animation instanceof CSSTransition &&
                                    animation.playState === 'running',
                            ).length,
                ),
            )
            .toBe(0);
        await page.getByLabel('Vrijeme dana').fill('780');
        await expect(landscape).toHaveAttribute('data-footer-phase', 'day');
        // Axe cannot resolve the fixed sky and translucent reading veil as a
        // background at night. The sky's reading surface has a pixel test.
        const accessibility = await new AxeBuilder({ page })
            .include('.site-footer')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
            .analyze();
        expect(accessibility.violations).toEqual([]);
    });
}

test('uses the night garden despite the old off preference', async ({
    mount,
    page,
}) => {
    await page.clock.setFixedTime(new Date('2026-08-24T21:00:00Z'));
    await mockPublicEnvironmentRequests(page);
    await page.evaluate(() => {
        localStorage.setItem('gredice-public-environment-enabled', 'false');
        localStorage.setItem('game-day-night-cycle-disabled', 'true');
    });
    await mount(
        <PublicChromeProvider>
            <PublicFooter />
        </PublicChromeProvider>,
    );

    const landscape = page.getByTestId('public-footer-landscape');
    await expect(
        page.getByRole('switch', { name: 'Ambijentalna pozadina' }),
    ).toHaveCount(0);
    await expect(page.getByTestId('public-environment-backdrop')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/dark/u);
    await expect(landscape).toHaveAttribute('data-footer-phase', 'night');
    await landscape.scrollIntoViewIfNeeded();
    await expect(landscape.locator('img')).toHaveAttribute(
        'src',
        /footer-night/u,
    );

    await page.evaluate(() => {
        window.dispatchEvent(new Event('game-day-night-cycle-disabled-change'));
    });
    await expect(page.locator('html')).toHaveClass(/dark/u);
    await expect(landscape).toHaveAttribute('data-footer-phase', 'night');
    await expect
        .poll(() =>
            landscape
                .locator('img')
                .evaluate(
                    (element: HTMLImageElement) =>
                        element.complete && element.naturalWidth > 0,
                ),
        )
        .toBe(true);
});
