import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/experimental-ct-react';
import { GardenThemeProviderStory } from './GardenThemeProviderStory';

test('only the clock theme persists and restores a dark bootstrap on the next visit', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2026-11-30T12:00:00Z') });
    await page.evaluate(() => localStorage.setItem('theme', 'light'));
    const component = await mount(<GardenThemeProviderStory />);
    const root = page.locator('html');
    const storedTheme = page.getByTestId('stored-theme');
    await expect(root).toHaveClass(/\bdark\b/u);
    await expect(storedTheme).toHaveText('light');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe(
        'light',
    );

    await page.clock.setSystemTime(new Date('2026-11-30T21:30:00Z'));
    await page.clock.runFor(60_000);
    await expect(storedTheme).toHaveText('dark');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe(
        'dark',
    );

    await component.update(<GardenThemeProviderStory timeOfDay={0.5} />);
    await expect(root).toHaveClass(/\blight\b/u);
    await expect(storedTheme).toHaveText('dark');
    await component.unmount();

    // Render outside Playwright's component transform, which replaces JSX with mount references.
    const markup = execFileSync(
        process.execPath,
        [
            '--import',
            'tsx',
            '--input-type=module',
            '--eval',
            `
                import { createElement } from 'react';
                import { renderToStaticMarkup } from 'react-dom/server';
                import { GardenThemeProvider } from './components/providers/GardenThemeProvider.tsx';
                process.stdout.write(renderToStaticMarkup(
                    createElement(GardenThemeProvider, null, 'Garden content'),
                ));
            `,
        ],
        { cwd: new URL('../', import.meta.url), encoding: 'utf8' },
    );
    await page.setContent(`<!doctype html><html><body>${markup}</body></html>`);

    await expect(root).toHaveClass(/\bdark\b/u);
    await expect(page.getByText('Garden content')).toBeVisible();
});

test('another tab’s theme update leaves the night scene dark without writing back', async ({
    mount,
    page,
}) => {
    await page.clock.setFixedTime(new Date('2026-11-30T21:30:00Z'));
    await page.evaluate(() => localStorage.setItem('theme', 'dark'));
    await mount(<GardenThemeProviderStory />);
    const storedTheme = page.getByTestId('stored-theme');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/u);
    await expect(storedTheme).toHaveText('dark');

    await page.evaluate(() => {
        const setItem = Storage.prototype.setItem;
        const writes = document.createElement('output');
        writes.dataset.testid = 'theme-writes';
        writes.textContent = '0';
        document.body.append(writes);
        Storage.prototype.setItem = function (key, value) {
            if (this === localStorage && key === 'theme') {
                writes.textContent = String(Number(writes.textContent) + 1);
            }
            setItem.call(this, key, value);
        };
        // A real cross-tab event arrives after shared storage has changed.
        setItem.call(localStorage, 'theme', 'light');
        window.dispatchEvent(
            new StorageEvent('storage', {
                key: 'theme',
                oldValue: 'dark',
                newValue: 'light',
                storageArea: localStorage,
                url: window.location.href,
            }),
        );
    });

    await expect(storedTheme).toHaveText('light');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/u);
    await expect(page.getByTestId('theme-writes')).toHaveText('0');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe(
        'light',
    );
});

test('the clock theme follows a shared change to Uvijek dan', async ({
    mount,
    page,
}) => {
    await page.clock.setFixedTime(new Date('2026-11-30T21:30:00Z'));
    await page.evaluate(() => localStorage.setItem('theme', 'dark'));
    await mount(<GardenThemeProviderStory />);
    const storedTheme = page.getByTestId('stored-theme');
    await expect(storedTheme).toHaveText('dark');

    await page.evaluate(() => {
        const key = 'game-day-night-cycle-disabled';
        localStorage.setItem(key, 'true');
        window.dispatchEvent(
            new StorageEvent('storage', {
                key,
                newValue: 'true',
                storageArea: localStorage,
            }),
        );
    });

    await expect(storedTheme).toHaveText('light');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/u);
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe(
        'light',
    );
});
