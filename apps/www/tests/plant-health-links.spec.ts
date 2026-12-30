import { expect, test } from './fixtures';

test('plant health sources fit narrow screens without clipping their labels', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/bolesti/koncentricna-pjegavost-rajcice');
    const main = page.getByRole('main');
    const source = main
        .getByRole('link', { name: /University of Minnesota Extension/i })
        .first();
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute('href', /^https:\/\//u);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
});
