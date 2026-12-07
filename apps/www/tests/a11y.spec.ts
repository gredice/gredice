import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

const FALLBACK_ROUTES = ['/'];
const EXTERNAL_REWRITE_PREFIXES = ['/novosti'];
const REDIRECT_ONLY_ROUTES = [
    '/prijava/facebook-prijava/povratak',
    '/prijava/google-prijava/povratak',
];

function isExternalRewriteRoute(route: string): boolean {
    return EXTERNAL_REWRITE_PREFIXES.some(
        (prefix) => route === prefix || route.startsWith(`${prefix}/`),
    );
}

function getRoutesToCheck(): string[] {
    try {
        const sitemapRoutes = JSON.parse(
            readFileSync('./tests/sitemap-pages.json', 'utf8'),
        ) as string[];
        return sitemapRoutes.length > 0 ? sitemapRoutes : FALLBACK_ROUTES;
    } catch {
        return FALLBACK_ROUTES;
    }
}

test.describe('accessibility axe smoke tests', () => {
    test.describe.configure({ timeout: 60_000 });

    for (const url of getRoutesToCheck()) {
        test(`page ${url} has no serious axe violations`, async ({ page }) => {
            test.skip(
                isExternalRewriteRoute(url),
                'Route is rendered by a different app behind a www rewrite.',
            );
            test.skip(
                REDIRECT_ONLY_ROUTES.includes(url),
                'Route immediately forwards the browser after an OAuth callback.',
            );

            // Keep the smoke test deterministic while the public sky follows
            // real time. Night contrast is covered by the pixel contrast suite.
            await page.clock.setFixedTime(new Date('2026-09-23T11:00:00Z'));
            await page.goto(url, { waitUntil: 'domcontentloaded' });
            await expect(page.locator('html')).not.toHaveClass(/dark/u);

            const results = await new AxeBuilder({ page })
                .withTags(['wcag2a', 'wcag2aa'])
                // Cross-origin embeds such as Google Maps expose third-party UI
                // that can change independently of Gredice and fail CI.
                .setLegacyMode()
                .analyze();

            const seriousViolations = results.violations.filter(
                (violation) =>
                    violation.impact === 'serious' ||
                    violation.impact === 'critical',
            );

            expect(
                seriousViolations,
                JSON.stringify(seriousViolations, null, 2),
            ).toEqual([]);
        });
    }
});

test.describe('accessibility in the night theme', () => {
    test.describe.configure({ timeout: 60_000 });

    for (const url of ['/docs']) {
        test(`page ${url} has no color contrast violations at night`, async ({
            page,
        }) => {
            // The public sky switches to the dark palette at night. Axe skips
            // the sky layers, so it reads the root's theme background instead.
            await page.clock.setFixedTime(new Date('2026-09-23T22:00:00Z'));
            await page.goto(url, { waitUntil: 'domcontentloaded' });
            await expect(page.locator('html')).toHaveClass(/dark/u);

            const results = await new AxeBuilder({ page })
                .withRules(['color-contrast'])
                .analyze();

            expect(
                results.violations,
                JSON.stringify(results.violations, null, 2),
            ).toEqual([]);
        });
    }
});

test.describe('skip navigation', () => {
    for (const width of [390, 1280]) {
        test(`skips the site navigation at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 800 });
            await page.goto('/o-nama', { waitUntil: 'domcontentloaded' });

            const skipLink = page.getByRole('link', {
                name: 'Preskoči na glavni sadržaj',
            });
            const main = page.getByRole('main');
            await expect(skipLink).not.toBeInViewport();

            await page.keyboard.press('Tab');
            await expect(skipLink).toBeFocused();
            await expect(skipLink).toBeInViewport();
            // WCAG 2.4.7: keyboard focus draws a visible outline.
            await expect(skipLink).toHaveCSS('outline-style', 'solid');
            await expect(skipLink).toHaveCSS('outline-width', '2px');

            await page.keyboard.press('Enter');
            await expect(main).toBeFocused();
            // The next Tab reaches the first link in main, not the site navigation.
            await page.keyboard.press('Tab');
            await expect(
                main.getByRole('link', {
                    name: 'službene podatke o tvrtki',
                }),
            ).toBeFocused();
        });
    }
});
