import { expect, test } from './fixtures';

test('seed and brand catalogues keep mobile search and package details reachable', async ({
    page,
}) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/sjeme');
    await expect(page.locator('html')).toHaveAttribute(
        'data-public-environment',
        'on',
    );
    const main = page.getByRole('main');
    const search = main.getByRole('textbox', { name: 'Pretraga' });
    const count = main.getByText(/^[\d.]+ pakiranj[ae] sjemena$/);
    await expect(search).toBeInViewport();
    await expect(count).toBeVisible();
    const total = await count.textContent();
    await search.fill('nema-ovog-pakiranja');
    await expect(count).toHaveText('0 pakiranja sjemena');
    await expect(main.getByText('Nema rezultata pretrage.')).toBeVisible();
    await main.getByRole('button', { name: 'Očisti pretragu' }).click();
    await expect(count).toHaveText(total ?? '');

    await main.getByRole('link', { name: 'Brendovi sjemena' }).press('Enter');
    await expect(main.locator('h1')).toHaveText('Brendovi sjemena');
    await main.getByRole('link', { name: 'Sva sjemena' }).press('Enter');
    await expect(main.locator('h1')).toHaveText('Sjeme');
    await main
        .locator('a[href^="/sjeme/"]:not([href="/sjeme/brendovi"])')
        .first()
        .press('Enter');
    await expect(
        main.getByRole('heading', { name: 'Informacije o pakiranju' }),
    ).toBeVisible();
    await expect(main.locator('a[href*="/sorte/"]')).toBeVisible();
    await main.getByRole('link', { name: /^Otvori brend / }).press('Enter');
    await expect(main.locator('#brand-seed-search')).toBeInViewport();
    await expect(
        main.getByRole('region', { name: /^Sjeme brenda / }),
    ).toBeVisible();
    await expect(count).toHaveText(/^[1-9]/);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
});
