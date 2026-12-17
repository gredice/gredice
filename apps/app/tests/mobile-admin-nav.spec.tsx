import { expect, test } from '@playwright/experimental-ct-react';
import { MobileAdminNavHarness } from '../playwright/MobileAdminNavHarness';

test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({
            json: {
                id: 'admin',
                displayName: 'Ana',
                userName: 'ana@example.test',
                avatarUrl:
                    'https://cdn.gredice.com/avatars/flower-gardener.webp',
                achievementCount: 10,
            },
        }),
    );
});

test('mobile drawer contains keyboard focus and restores it on close', async ({
    mount,
    page,
}) => {
    await mount(<MobileAdminNavHarness />);
    const opener = page.getByRole('button', { name: 'Otvori izbornik' });
    const dialog = page.getByRole('dialog', {
        name: 'Administracijski izbornik',
    });
    const review = dialog.getByRole('button', { name: 'Povratne informacije' });
    await expect(dialog).not.toBeVisible();
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole('button', { name: 'Zatvori', exact: true });
    await expect(close).toBeFocused();
    // Focus can settle before the entrance transition reaches the viewport edge.
    await expect.poll(async () => (await dialog.boundingBox())?.x).toBe(0);
    const bounds = await dialog.boundingBox();
    expect(bounds?.height).toBe(844);
    expect(bounds && bounds.width < 390).toBeTruthy();
    // Reverse from the first control, then tab forward across the last boundary.
    await page.keyboard.press('Shift+Tab');
    await expect
        .poll(() =>
            dialog.evaluate((element) =>
                element.contains(document.activeElement),
            ),
        )
        .toBe(true);
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    // The module rail starts with the profile menu; the panel keeps the review button.
    await page.keyboard.press('Tab');
    await expect(
        dialog.getByRole('button', { name: 'Razina 5 Ana', exact: true }),
    ).toBeFocused();
    await expect(review).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(
        page.getByRole('textbox', { name: 'Polje iza izbornika' }),
    ).toBeFocused();
    // The close button follows the same restoration path.
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(close).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
});

test('module rail switches the panel and search finds pages in every module', async ({
    mount,
    page,
}) => {
    await mount(<MobileAdminNavHarness />);
    await page.getByRole('button', { name: 'Otvori izbornik' }).click();
    const dialog = page.getByRole('dialog', {
        name: 'Administracijski izbornik',
    });
    const panelTitle = dialog.locator('[data-gredice-admin-nav-panel] h2');
    await expect(panelTitle).toHaveText('Početna');

    const management = dialog.getByRole('button', { name: 'Upravljanje' });
    await expect(management).toHaveAttribute('aria-pressed', 'false');
    await management.click();
    await expect(management).toHaveAttribute('aria-pressed', 'true');
    await expect(panelTitle).toHaveText('Upravljanje');
    await expect(dialog.getByRole('link', { name: 'Raspored' })).toBeVisible();

    const reports = dialog.getByRole('button', { name: 'Izvještaji' });
    await expect(reports).toHaveAttribute('aria-expanded', 'true');
    await reports.click();
    await expect(reports).toHaveAttribute('aria-expanded', 'false');
    await expect(
        dialog.getByRole('link', { name: 'Statistika sijanja' }),
    ).toBeHidden();

    const search = dialog.getByRole('searchbox', {
        name: 'Traži stranicu u svim modulima',
    });
    await search.fill('farme cijene');
    await expect(panelTitle).toHaveText('Rezultati pretrage');
    await expect(
        dialog.getByRole('heading', { name: 'Administracija · Farme' }),
    ).toBeVisible();
    await expect(
        dialog.getByRole('link', { name: 'Cijene radnji' }),
    ).toBeVisible();

    await search.fill('izvjestaji');
    await expect(
        dialog.getByRole('link', { name: 'Statistika sijanja' }),
    ).toBeVisible();

    await search.fill('nepostojece');
    await expect(
        dialog.getByText('Nema stranica za „nepostojece”'),
    ).toBeVisible();

    // Escape clears the search before it can close the drawer.
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await expect(dialog).toBeVisible();
    await expect(panelTitle).toHaveText('Upravljanje');
});
