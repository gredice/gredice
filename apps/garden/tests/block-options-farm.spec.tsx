import { FarmGameSceneFixture } from './FarmGameSceneFixture';
import { expect, test } from './webglComponentTest';

test('Farm uses the game menu to rotate a protected bed without a customer garden', async ({
    mount,
    page,
}) => {
    test.setTimeout(90000);
    // The test server has no Next image optimiser.
    await page.route('**/_next/image**', (route) =>
        route.fulfill({
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>',
            contentType: 'image/svg+xml',
        }),
    );
    await page.setViewportSize({ width: 1024, height: 768 });
    const unexpected: string[] = [];
    await page.route('**/api/**', async (route) => {
        const url = new URL(route.request().url());
        if (
            route.request().method() !== 'GET' ||
            !url.pathname.includes('/data/weather')
        )
            unexpected.push(url.pathname);
        await route.fulfill({ json: null });
    });
    // Farm loads the Garden HUD and models from the Garden origin.
    // Serve those same files from the local component server.
    await page.route('https://vrt.gredice.com/**', async (route) => {
        const { pathname, search } = new URL(route.request().url());
        const response = await route.fetch({
            url: new URL(pathname + search, page.url()).href,
        });
        await route.fulfill({
            response,
            headers: {
                ...response.headers(),
                'access-control-allow-origin': '*',
            },
        });
    });
    await mount(<FarmGameSceneFixture />);
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Gredice').click({ timeout: 45000 });
    await button('Gredica 2 · prazna').click();
    await expect(button('Pomakni')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /^Obriši/ })).toHaveAttribute(
        'aria-disabled',
        'true',
    );
    const icon = button('Okreni').locator('img');
    await expect(icon).toHaveAttribute(
        'src',
        'https://vrt.gredice.com/assets/hud/block-rotate.webp',
    );
    await expect
        .poll(() =>
            icon.evaluate((image: HTMLImageElement) => image.naturalWidth),
        )
        .toBeGreaterThan(0);
    await button('Okreni').click();
    await expect(page.getByTestId('farm-bed')).toHaveText('bed-2:1', {
        timeout: 15000,
    });
    expect(
        await page.evaluate(() => localStorage.getItem('farm-layout')),
    ).toBeNull();
    expect(unexpected).toEqual([]);
});
