import { expect, test } from './fixtures';

test.describe('mobile 3D catalogue', () => {
    test.use({ viewport: { width: 360, height: 800 } });
    test.setTimeout(60_000);

    test('opens the plant gallery and recovers from an empty search', async ({
        page,
    }) => {
        await page.goto('/blokovi');
        const main = page.getByRole('main');
        await expect(main.locator('#block-search')).toBeInViewport();
        await main.getByRole('link', { name: 'Biljke u 3D' }).press('Enter');
        await expect(main.locator('h1')).toHaveText('Biljke');
        const field = main.locator('#plant-search');
        await expect(field).toBeInViewport();
        await field.fill('nema-ove-biljke');
        await expect(main.getByText('Nema rezultata pretrage.')).toBeVisible();
        await main.getByRole('button', { name: 'Očisti pretragu' }).click();
        await expect(
            main.getByRole('link', { name: 'Rajčica', exact: true }),
        ).toHaveAttribute('href', '/blokovi/biljke/rajcica');
        await expect(main.getByText('Nema rezultata pretrage.')).toBeHidden();
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(360);
    });

    test('links the pet navigation to illustrated profiles', async ({
        page,
    }) => {
        await page.goto('/blokovi/ljubimci');
        const nav = page.getByRole('navigation', { name: 'Ljubimci u vrtu' });
        await expect(nav.getByRole('link', { name: /Zec/ })).toHaveAttribute(
            'href',
            '#zec',
        );
        await expect(nav.getByRole('link', { name: /Ovca/ })).toHaveAttribute(
            'href',
            '#ovca',
        );
        await nav.getByRole('link', { name: /Ovca/ }).press('Enter');
        await expect(page.locator('#ovca h2')).toBeInViewport();
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(360);
    });
});
