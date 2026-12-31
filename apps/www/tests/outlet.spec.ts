import { expect, test } from './fixtures';

test('Outlet keeps the seasonal catalogue and calendar accessible without active offers', async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/outlet');
    const main = page.getByRole('main');
    const empty = main.getByRole('region', {
        name: 'Trenutno nema aktivnih outlet ponuda',
    });
    const offers = main.getByRole('region', {
        name: 'Dostupne outlet sadnice',
    });
    await expect(empty.or(offers)).toBeVisible();
    if (await offers.isVisible()) {
        await expect(
            offers.getByRole('link', { name: /Razgledaj u 3D vrtu/ }).first(),
        ).toBeVisible();
        return;
    }
    await expect(
        empty.getByRole('link', { name: 'Pregledaj biljke' }),
    ).toHaveAttribute('href', '/biljke');
    const calendar = empty.getByRole('link', { name: 'Kalendar sjetve' });
    await expect(calendar).toHaveAttribute('href', '/biljke?pregled=kalendar');
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
    await calendar.press('Enter');
    await expect(page).toHaveURL(/\/biljke\?pregled=kalendar$/u);
});
