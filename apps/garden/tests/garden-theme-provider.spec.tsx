import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/experimental-ct-react';
import { getGardenThemeBootstrapScript } from '../lib/theme/gardenThemeBootstrap';
import { GardenThemeHydrationStory } from './GardenThemeHydrationStory';
import { GardenThemeProviderStory } from './GardenThemeProviderStory';

function renderProviderMarkup() {
    // Render outside Playwright's component transform, which replaces JSX with mount references.
    return execFileSync(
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
                    createElement(GardenThemeProvider, null, createElement('span', null, 'Garden content')),
                ));
            `,
        ],
        { cwd: new URL('../', import.meta.url), encoding: 'utf8' },
    );
}

for (const scenario of [
    {
        name: 'a first visit at night',
        time: '2026-11-30T21:30:00Z',
        expected: 'dark',
    },
    {
        name: 'a stale light theme at night',
        time: '2026-11-30T21:30:00Z',
        storedTheme: 'light',
        expected: 'dark',
    },
    {
        name: 'a stale dark theme in the morning',
        time: '2026-11-30T09:00:00Z',
        storedTheme: 'dark',
        expected: 'light',
    },
    {
        name: 'Uvijek dan at night',
        time: '2026-11-30T21:30:00Z',
        storedTheme: 'dark',
        alwaysDay: true,
        expected: 'light',
    },
    {
        name: 'blocked storage at night',
        time: '2026-11-30T21:30:00Z',
        blockedStorage: 'read',
        expected: 'dark',
    },
    {
        name: 'a stale light theme when writes are blocked',
        time: '2026-11-30T21:30:00Z',
        storedTheme: 'light',
        blockedStorage: 'write',
        expected: 'dark',
    },
]) {
    test(`the server HTML paints the clock theme for ${scenario.name}`, async ({
        page,
    }) => {
        await page.clock.setFixedTime(new Date(scenario.time));
        await page.evaluate(({ storedTheme, alwaysDay, blockedStorage }) => {
            if (storedTheme) {
                localStorage.setItem('theme', storedTheme);
            }
            if (alwaysDay) {
                localStorage.setItem('game-day-night-cycle-disabled', 'true');
            }
            if (blockedStorage === 'read') {
                Object.defineProperty(window, 'localStorage', {
                    get() {
                        throw new DOMException(
                            'Storage blocked',
                            'SecurityError',
                        );
                    },
                });
            }
            if (blockedStorage === 'write') {
                Storage.prototype.setItem = () => {
                    throw new DOMException(
                        'Storage full',
                        'QuotaExceededError',
                    );
                };
            }
        }, scenario);

        await page.setContent(`<!doctype html><html class="keep">
            <head><script>${getGardenThemeBootstrapScript()}</script></head>
            <body>
                <script>document.body.dataset.initialTheme = document.documentElement.style.colorScheme;</script>
                ${renderProviderMarkup()}
            </body></html>`);

        await expect(page.locator('body')).toHaveAttribute(
            'data-initial-theme',
            scenario.expected,
        );
        await expect(page.locator('html')).toHaveClass(
            `keep ${scenario.expected}`,
        );
        await expect(page.locator('html')).toHaveCSS(
            'color-scheme',
            scenario.expected,
        );
        await expect(page.getByText('Garden content')).toBeVisible();
        if (!scenario.blockedStorage) {
            expect(
                await page.evaluate(() => localStorage.getItem('theme')),
            ).toBe(scenario.expected);
        }
    });
}

test('React hydrates the night theme when a stale stored theme cannot be updated', async ({
    mount,
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            errors.push(message.text());
        }
    });
    await page.clock.setFixedTime(new Date('2026-11-30T21:30:00Z'));
    await page.evaluate(() => {
        localStorage.setItem('theme', 'light');
        Storage.prototype.setItem = () => {
            throw new DOMException('Storage full', 'QuotaExceededError');
        };
    });
    await page.addScriptTag({ content: getGardenThemeBootstrapScript() });
    const root = page.locator('html');
    await expect(root).toHaveClass('dark');

    await page.evaluate(() => {
        const observer = new MutationObserver((changes) => {
            // Observe old values so an intermediate light class is visible too.
            if (
                changes.some((change) =>
                    change.oldValue?.split(' ').includes('light'),
                )
            ) {
                document.body.dataset.hydrationThemeFlash = 'true';
            }
        });
        observer.observe(document.documentElement, {
            attributeFilter: ['class'],
            attributeOldValue: true,
        });
    });
    await mount(<GardenThemeHydrationStory markup={renderProviderMarkup()} />);

    await expect(page.getByText('Garden content')).toHaveAttribute(
        'data-hydrated',
        'true',
    );
    await expect(root).toHaveClass('dark');
    expect(
        await page.locator('body').getAttribute('data-hydration-theme-flash'),
    ).toBeNull();
    expect(errors).toEqual([]);
});

test('only the clock theme persists when the scene changes', async ({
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
