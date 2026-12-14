import { expect, test } from '@playwright/test';

test('scene launcher encodes only non-default settings and resets the URL', async ({
    page,
}) => {
    await page.goto('/debug');
    const scene = page.getByRole('link', { name: 'Otvori scenu' });
    const reset = page.getByRole('button', { name: 'Vrati zadano' });
    await expect(scene).toHaveAttribute('href', '/debug/profile/game');
    await expect(reset).toBeDisabled();
    const meadow = page.getByRole('switch', { name: /Livada/ });
    await expect(meadow).not.toBeChecked();
    await meadow.click();
    await expect(scene).toHaveAttribute('href', '/debug/profile/game?meadow=1');
    await reset.click();
    await expect(meadow).not.toBeChecked();
    await page.getByRole('radio', { name: 'Teren' }).press('Space');
    await expect(scene).toHaveAttribute(
        'href',
        '/debug/profile/game?profile=terrain',
    );

    await page.getByRole('radio', { name: 'Kiša' }).press('Space');
    await page.keyboard.press('ArrowRight');
    await page.getByRole('radio', { name: 'Visoka' }).press('Space');
    await page.getByRole('radio', { name: 'Životinje' }).press('Space');
    for (const toggle of await page.getByRole('switch').all()) {
        await toggle.click();
    }
    await expect(scene).toHaveAttribute(
        'href',
        '/debug/profile/game?mode=snow&quality=high&profile=fauna-heavy&details=0&hud=1&debugHud=1&controls=1&avatar=1&meadow=1&swamp=1&sand=1&soil=1&stone=1',
    );

    await reset.click();
    await expect(scene).toHaveAttribute('href', '/debug/profile/game');
    await expect(page.getByRole('radio', { name: 'Vedro' })).toBeChecked();
    await expect(page.getByRole('switch', { name: /Detalji/ })).toBeChecked();
});

test('debug pages share navigation on a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto('/debug');
    const navigation = page.getByRole('navigation', { name: 'Debug' });
    const flags = navigation.getByRole('link', { name: 'Zastavice značajki' });
    const overview = navigation.getByRole('link', { name: 'Pregled' });
    await expect(overview).toHaveAttribute('aria-current', 'page');
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await flags.click();
    await expect(flags).toHaveAttribute('aria-current', 'page');
    await expect(
        page.getByText('Prijavi se s administratorskim računom', {
            exact: false,
        }),
    ).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await overview.click();
    await expect(
        page.getByRole('heading', { name: 'Pokretač scene' }),
    ).toBeVisible();
});
