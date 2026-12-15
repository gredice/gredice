import { expect, test } from '@playwright/test';
import { webglLaunchOptions } from '../playwright/webgl';

test.use({
    launchOptions: webglLaunchOptions,
    viewport: { width: 650, height: 830 },
});

test('reviewing blocks follows the grid order and retains the preview options', async ({
    page,
}) => {
    test.setTimeout(60_000);
    const settings = '?date=2026-06-15&rotation=1&variant=2';
    const grid = '/debug/entities';
    const picker = page
        .getByRole('navigation', { name: 'Pregled blokova' })
        .getByRole('combobox');
    const previous = page.getByRole('link', { name: 'Prethodni blok' });
    const next = page.getByRole('link', { name: 'Sljedeći blok' });

    await page.goto(`${grid}${settings}`, { waitUntil: 'domcontentloaded' });
    await expect(
        page.getByRole('button', { name: 'Povratne informacije (UIer)' }),
    ).toBeEnabled();
    await expect(picker).toHaveText('Svi blokovi');
    await picker.click();
    const options = page.getByRole('option');
    await expect(options.first()).toBeVisible();
    const names = await options
        .filter({ hasNotText: 'Svi blokovi' })
        .allTextContents();
    const first = names[0];
    const last = names[names.length - 1];
    await page.getByRole('combobox', { name: 'Pretraži blokove' }).fill('kozu');
    await page.getByRole('option', { name: 'GoatShelter' }).click();
    await expect(page).toHaveURL(`${grid}/GoatShelter${settings}`);
    await expect(picker).toHaveText('GoatShelter');
    await expect(
        page
            .locator('canvas[data-garden-scene-lifecycle="interaction-ready"]')
            .first(),
    ).toBeVisible({ timeout: 25_000 });

    await page.goBack();
    await expect(picker).toHaveText('Svi blokovi');
    await page.goForward();
    await expect(picker).toHaveText('GoatShelter');
    await picker.click();
    await page.getByRole('combobox', { name: 'Pretraži blokove' }).fill(first);
    await page.getByRole('option', { name: first, exact: true }).click();
    await expect(picker).toHaveText(first);
    await previous.click();
    await expect(picker).toHaveText(last);
    await next.click();
    await expect(picker).toHaveText(first);
    await page.goBack();
    await expect(picker).toHaveText(last);
    await page.setViewportSize({ width: 320, height: 780 });
    const header = page.locator('header:visible').first();
    expect(
        await header.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
        ),
    ).toBe(true);
    await page.getByRole('link', { name: 'Svi blokovi' }).click();
    await expect(page).toHaveURL(`${grid}${settings}`);
    await expect(picker).toHaveText('Svi blokovi');
});

test('UIer feedback is opt-in and stays active when stepping between blocks', async ({
    page,
}) => {
    test.setTimeout(60_000);
    let requests = 0;
    await page.route('https://uier.io/toolbar.js', (route) => {
        requests++;
        return route.fulfill({
            contentType: 'application/javascript',
            body: '',
        });
    });
    const feedback = page.getByRole('button', {
        name: 'Povratne informacije (UIer)',
    });
    const toolbar = page.locator('script[data-uier-project]');
    await page.goto('/debug/entities/FireflyJar?rotation=1', {
        waitUntil: 'domcontentloaded',
    });
    await expect(feedback).toBeEnabled();
    await expect(feedback).toHaveAttribute('aria-pressed', 'false');
    expect(requests).toBe(0);
    await feedback.click();
    await page.waitForURL(/review=true/);
    await expect(feedback).toHaveAttribute('aria-pressed', 'true');
    await expect(toolbar).toHaveCount(1);
    await expect.poll(() => requests).toBe(1);
    expect(
        await page.evaluate(() => sessionStorage.getItem('gredice:uier:owner')),
    ).toBe('garden');
    await page.getByRole('link', { name: 'Sljedeći blok' }).click();
    await expect(page).toHaveURL(
        '/debug/entities/EnamelGardenLamp?rotation=1&review=true',
    );
    await expect(feedback).toHaveAttribute('aria-pressed', 'true');
    await expect(toolbar).toHaveCount(1);
    await feedback.click();
    await page.waitForURL(/review=false/);
    await expect(feedback).toBeEnabled();
    await expect(feedback).toHaveAttribute('aria-pressed', 'false');
    await expect(toolbar).toHaveCount(0);
    expect(requests).toBe(1);
});
