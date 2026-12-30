import { expect, test } from './fixtures';

test.use({ viewport: { width: 360, height: 800 }, javaScriptEnabled: false });

test('the mobile referral guide shows both amounts and both ways to use a code', async ({
    page,
}) => {
    await page.goto('/preporuke');
    const main = page.getByRole('main');
    const header = main.locator('header');
    await expect(header).toContainText('10.000 suncokreta');
    await expect(header).toContainText('20.000 suncokreta');
    const guide = main.getByRole('region', {
        name: 'Kako funkcioniraju preporuke',
    });
    await expect(guide.getByRole('listitem')).toHaveCount(3);
    for (const name of ['Otvori i podijeli kod', 'Otvori i unesi kod']) {
        await expect(main.getByRole('link', { name })).toHaveAttribute(
            'href',
            'https://vrt.gredice.com/?pregled=preporuke',
        );
    }
    await expect(
        main.locator('a[aria-current="page"][href="/preporuke"]'),
    ).toHaveCount(1);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
});

test('the spending example uses a listed package and subtracts the order once', async ({
    page,
}) => {
    await page.goto('/suncokreti');
    const main = page.getByRole('main');
    const example = main.getByRole('region', { name: 'Primjer potrošnje' });
    const packages = main.getByRole('region', { name: 'Paketi suncokreta' });
    await expect(
        main.getByRole('link', { name: 'Pogledaj cjenik' }),
    ).toHaveAttribute('href', '/cjenik');
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    // The isolated fixture may have no published packages.
    if (!(await packages.getByText('Glavni paketi', { exact: true }).count())) {
        await expect(example).toHaveCount(0);
        return;
    }
    const artwork = example.locator('[data-sunflower-package-artwork]');
    const code = await artwork.getAttribute('data-sunflower-package-artwork');
    await expect(
        packages.locator(`[data-sunflower-package-artwork="${code}"]`),
    ).toHaveCount(1);
    const [total, charge, remaining] = (
        await example.locator('dd').allTextContents()
    ).map((text) => Number(text.replace(/\D/g, '')));
    expect(charge).toBeGreaterThan(0);
    expect(remaining).toBe(total - charge);
    expect(remaining).toBeGreaterThanOrEqual(0);
});
