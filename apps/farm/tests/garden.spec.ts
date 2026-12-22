import { expect, test } from '@playwright/test';

test('a direct farm garden URL requires sign in before loading any scene', async ({
    page,
}) => {
    await page.route('**/api/gredice/api/auth/last-login', (route) =>
        route.fulfill({ json: { provider: null } }),
    );
    await page.goto('/garden?farmId=1');
    await expect(page.locator('[data-farm-sign-in-shell]')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Spremi' })).toHaveCount(0);
});
