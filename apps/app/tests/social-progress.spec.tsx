import { expect, test } from '@playwright/experimental-ct-react';
import type { SocialPostProgress } from '../src/social/socialPublishingProgress';
import { SocialProgressStory } from './SocialProgressStory';

function row(
    id: number,
    status: SocialPostProgress['status'],
): SocialPostProgress {
    return {
        id,
        provider: 'instagram',
        providerAccountKey: 'gredice',
        destination: 'buffer:111111111111111111111111',
        postType: id === 11 ? 'image' : 'story',
        status,
        scheduledAt: null,
        nextCheckAt: status === 'submitted' ? Date.now() + 60_000 : null,
        uncertain: false,
        retryVersion: status === 'failed' ? 123 : null,
        failureMessage:
            status === 'failed' ? 'Provjeri dozvole za objavljivanje.' : null,
        providerPermalink:
            status === 'published' ? 'https://example.com/objava' : null,
    };
}

test('accepted delivery survives navigation and refresh and retries just the failed Story once', async ({
    mount,
    page,
}) => {
    let rows = [row(11, 'submitting'), row(12, 'queued')];
    const reads: string[][] = [];
    await page.route('**/api/social-publishing/progress?*', async (route) => {
        reads.push(new URL(route.request().url()).searchParams.getAll('id'));
        await route.fulfill({ json: rows });
    });
    const app = await mount(<SocialProgressStory />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Instagram/ }).click();
    await dialog.getByRole('button', { name: 'Oboje' }).click();
    await dialog.getByLabel('Sadržaj objave').fill('U pozadini');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/vrt.jpg');
    await dialog.getByRole('button', { name: 'Način slanja' }).click();
    await page.getByRole('menuitem', { name: 'Objavi sada' }).click();
    await dialog.getByRole('button', { name: 'Objavi sada (2)' }).click();
    await expect(dialog).toHaveCount(0);
    const panel = page.getByRole('region', { name: 'Slanje objava' });
    await expect(panel).toContainText('Prihvaćeno za slanje');
    await expect(panel).toContainText('Slanje');
    await expect(panel).not.toContainText('Objavljeno');
    expect(reads[0]).toEqual(['11', '12']);
    const toggle = panel.getByRole('button', { name: /Prihvaćeno za slanje/ });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Početna' }).click();
    rows = [row(11, 'published'), row(12, 'submitting')];
    await expect(panel).toContainText('Objavljeno');
    await toggle.click();
    await expect(
        panel.getByRole('link', { name: 'Otvori objavu' }),
    ).toHaveAttribute('href', 'https://example.com/objava');
    await expect(panel).toContainText('U obradi · 1');
    await expect(
        panel.getByRole('button', { name: /Pokušaj ponovno/ }),
    ).toHaveCount(0);
    expect(
        await page.evaluate(() =>
            sessionStorage.getItem('social-publishing:admin'),
        ),
    ).toBe('[11,12]');
    await app.unmount();
    rows = [row(11, 'published'), row(12, 'failed')];
    await mount(<SocialProgressStory />);
    await expect(panel).toContainText('Provjeri dozvole');
    const retry = panel.getByRole('button', {
        name: /Pokušaj ponovno.*Instagram.*Story/,
    });
    await expect(retry).toHaveCount(1);
    for (const width of [1280, 820, 360]) {
        await page.setViewportSize({ width, height: 800 });
        expect(
            await panel.evaluate(
                (el) =>
                    el.scrollWidth <= el.clientWidth &&
                    el.getBoundingClientRect().left >= 0,
            ),
        ).toBe(true);
        await expect(retry).toBeInViewport();
    }
    rows = [row(11, 'published'), row(12, 'submitted')];
    await retry.dblclick();
    await expect(panel).toContainText('Čeka potvrdu');
    await expect(panel).toContainText('Objavljeno · 1');
    await expect(retry).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute(
        'data-retry',
        JSON.stringify({ id: 12, version: 123 }),
    );
    await expect(page.locator('html')).toHaveAttribute('data-calls', '1');
    await expect(page.locator('html')).toHaveAttribute('data-refreshed', 'yes');
    await panel
        .getByRole('button', { name: 'Zatvori rezultate slanja' })
        .click();
    await expect(panel).toHaveCount(0);
    expect(
        await page.evaluate(() =>
            sessionStorage.getItem('social-publishing:admin'),
        ),
    ).toBeNull();
});

test('history allows retrying a confirmed failure only and a read error never repeats the mutation', async ({
    mount,
    page,
}) => {
    await page.route('**/api/social-publishing/progress?*', (route) =>
        route.fulfill({ status: 503 }),
    );
    await mount(<SocialProgressStory history />);
    await expect(page.getByText('Provjeri kanal')).toBeVisible();
    const retry = page.getByRole('button', { name: /Pokušaj ponovno/ });
    await expect(retry).toHaveCount(1);
    await retry.click();
    const panel = page.getByRole('region', { name: 'Slanje objava' });
    await expect(panel).toContainText('Status nije dostupan');
    await page.route('**/api/social-publishing/progress?*', (route) =>
        route.fulfill({ json: [row(12, 'published')] }),
    );
    await panel.getByRole('button', { name: 'Osvježi status' }).click();
    await expect(panel).toContainText('Objavljeno');
    await expect(page.locator('html')).toHaveAttribute('data-calls', '1');
});

test('the panel waits for the scheduled check and stops refreshing on confirmed or manual results', async ({
    mount,
    page,
}) => {
    const now = new Date('2026-12-17T10:00:00Z');
    await page.clock.install({ time: now });
    await page.evaluate(() =>
        sessionStorage.setItem('social-publishing:admin', '[11,12]'),
    );
    let reads = 0;
    const pending = {
        ...row(11, 'submitted'),
        nextCheckAt: now.getTime() + 60_000,
    };
    const manual = { ...row(12, 'submitted'), nextCheckAt: null };
    await page.route('**/api/social-publishing/progress?*', async (route) => {
        reads++;
        await route.fulfill({
            json: [reads === 1 ? pending : row(11, 'published'), manual],
        });
    });
    await mount(<SocialProgressStory />);
    const panel = page.getByRole('region', { name: 'Slanje objava' });
    await expect(panel).toContainText('Automatska provjera oko 11:01');
    await expect(panel).toContainText('Provjeri na platformi');
    await expect(
        panel.getByRole('button', { name: /Pokušaj ponovno/ }),
    ).toHaveCount(0);
    await page.clock.fastForward(45_000);
    expect(reads).toBe(1);
    await page.clock.fastForward(30_000);
    await expect(panel).toContainText('Objavljeno · 1');
    await expect(panel).not.toContainText('Čeka potvrdu');
    await expect(panel).toContainText('Poslano · 1');
    await page.clock.fastForward(600_000);
    expect(reads).toBe(2);
});

test('Instagram upload processing is distinct from delivery confirmation across background checks', async ({
    mount,
    page,
}) => {
    const now = new Date('2026-12-19T14:24:00Z');
    await page.clock.install({ time: now });
    await page.evaluate(() =>
        sessionStorage.setItem('social-publishing:admin', '[12]'),
    );
    let reads = 0;
    await page.route('**/api/social-publishing/progress?*', async (route) => {
        reads++;
        await route.fulfill({
            json: [
                reads < 3
                    ? {
                          ...row(12, 'submitting'),
                          destination: '1234',
                          mediaProcessing:
                              reads === 1 ? 'processing' : 'unavailable',
                          nextCheckAt: now.getTime() + reads * 60_000,
                      }
                    : row(12, 'published'),
            ],
        });
    });
    await mount(<SocialProgressStory />);
    const panel = page.getByRole('region', { name: 'Slanje objava' });
    await expect(panel).toContainText('Obrada medija · 1');
    await expect(panel).toContainText('Instagram obrađuje medij.');
    await expect(panel).toContainText('Objavit ćemo automatski');
    await expect(panel).toContainText('Sljedeća provjera oko 15:25');
    await expect(panel).not.toContainText(
        /Provjeri kanal|Čeka potvrdu|Objavljeno|Pokušaj ponovno/,
    );
    await page.clock.fastForward(45_000);
    expect(reads).toBe(1);
    await page.clock.fastForward(30_000);
    await expect(panel).toContainText('Nastavljamo provjeravati u pozadini.');
    await page.clock.fastForward(75_000);
    await expect(panel).toContainText('Objavljeno · 1');
    await expect(panel).not.toContainText('Obrada medija');
    await page.clock.fastForward(600_000);
    expect(reads).toBe(3);
});
