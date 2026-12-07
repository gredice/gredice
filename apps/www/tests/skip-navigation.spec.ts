import { expect, test } from './fixtures';

for (const width of [390, 1280]) {
    test(`skips the site navigation at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/o-nama', {
            waitUntil: 'domcontentloaded',
        });

        const skipLink = page.getByRole('link', {
            name: 'Preskoči na glavni sadržaj',
        });
        const main = page.getByRole('main');
        await expect(skipLink).not.toBeInViewport();

        await page.keyboard.press('Tab');
        await expect(skipLink).toBeFocused();
        await expect(skipLink).toBeInViewport();

        await page.keyboard.press('Enter');
        await expect(main).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(
            main.getByRole('link', {
                name: 'Pridruži se našoj WhatsApp zajednici',
            }),
        ).toBeFocused();
    });
}
