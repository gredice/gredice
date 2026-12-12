import { expect, test } from '@playwright/experimental-ct-react';
import { FarmAuthenticatedShellHarness } from '../../playwright/FarmAuthenticatedShellHarness';
import { FarmWeather } from './FarmWeather';

const sampleDay = {
    date: '2026-07-15',
    symbol: 3,
    minTemp: 16,
    maxTemp: 30,
    windStrength: 1,
    rain: 0,
    entries: Array.from({ length: 24 }, (_, time) => ({
        time,
        symbol: 3,
        temperature: 17 + time / 2,
        rain: 0,
        windStrength: 1,
        windDirection: 'N',
    })),
};
const now = {
    temperature: 22,
    measuredTemperature: 23.5,
    symbol: 3,
    rain: 0.2,
    snowAccumulation: 0,
    windSpeed: 1,
    isStale: false,
};

for (const width of [320, 390, 768, 1280]) {
    test(
        'loads the chosen farm and opens its hourly and daily forecast at ' +
            width +
            'px',
        async ({ mount, page }) => {
            await page.setViewportSize({ width, height: 844 });
            await page.clock.setFixedTime(new Date('2026-07-15T08:30:00Z'));
            const forecasts: string[] = [];
            await page.route('**/api/data/weather**', (route) => {
                const url = new URL(route.request().url());
                if (url.pathname.endsWith('/now')) {
                    return route.fulfill({
                        json: {
                            ...now,
                            measuredTemperature:
                                url.searchParams.get('farmId') === '42'
                                    ? 23.5
                                    : 15,
                        },
                    });
                }
                const cursor = url.searchParams.get('cursor');
                forecasts.push(cursor ?? 'initial');
                return route.fulfill({
                    json: {
                        items: (cursor ? [17, 18, 19] : [15, 16]).map((d) => ({
                            ...sampleDay,
                            date: `2026-07-${d}`,
                        })),
                        nextCursor: cursor ? null : 'next',
                    },
                });
            });
            await mount(
                <FarmAuthenticatedShellHarness>
                    <FarmWeather
                        farms={[
                            { id: 42, name: 'Voćnjak' },
                            { id: 7, name: 'Polje' },
                        ]}
                    />
                </FarmAuthenticatedShellHarness>,
            );
            const weather = page.getByRole('button', {
                name: /Vrijeme – Voćnjak, 23,5 °C/,
            });
            await expect(weather).toBeVisible();
            expect(forecasts).toEqual([]);
            await weather.click();
            const dialog = page.getByRole('dialog', { name: 'Vrijeme' });
            await expect(
                dialog.getByText('Djelomično oblačno', { exact: true }),
            ).toBeVisible();
            await expect(dialog.getByText('0,2 mm')).toBeVisible();
            await expect(
                dialog.getByRole('heading', { name: 'Sljedeći sati' }),
            ).toBeVisible();
            await expect(
                dialog.locator('ul').first().locator('li'),
            ).toHaveCount(6);
            await expect(
                dialog.locator('ul').first().getByText('11 h'),
            ).toBeVisible();
            expect(forecasts).toEqual(['initial', 'next']);
            await expect(dialog.locator('details')).toHaveCount(3);
            await dialog.getByRole('button', { name: 'Svi dani' }).click();
            await expect(dialog.locator('details')).toHaveCount(5);
            await dialog.locator('summary').first().click();
            await expect(dialog.locator('details[open] li')).toHaveCount(24);
            await expect(
                dialog.locator('details[open]').getByText('23 h'),
            ).toBeVisible();
            expect(
                await dialog.evaluate(
                    (node) => node.scrollWidth <= node.clientWidth,
                ),
            ).toBeTruthy();
            await dialog
                .getByRole('combobox', { name: 'Farma' })
                .selectOption('7');
            await expect(dialog.getByText('15 °C')).toBeVisible();
            await dialog.getByRole('button', { name: 'Natrag' }).click();
            await expect(
                page.getByRole('button', { name: /Vrijeme – Polje, 15 °C/ }),
            ).toBeVisible();
        },
    );
}

test('weather failure keeps manual refresh available and does not invent conditions', async ({
    mount,
    page,
}) => {
    let available = false;
    await page.route('**/api/data/weather**', (route) =>
        available && route.request().url().includes('now')
            ? route.fulfill({ json: now })
            : route.fulfill({ status: 503 }),
    );
    await mount(
        <FarmAuthenticatedShellHarness>
            <FarmWeather farms={[{ id: 1, name: 'Polje' }]} />
        </FarmAuthenticatedShellHarness>,
    );
    await page.getByRole('button', { name: /Vrijeme – Polje/ }).click();
    const weather = page.getByRole('dialog');
    await expect(
        weather.getByText('Trenutačno vrijeme nije dostupno.'),
    ).toBeVisible();
    await expect(weather.getByText('Prognoza nije dostupna.')).toBeVisible();
    await expect(weather.getByText('0 °C')).toHaveCount(0);
    available = true;
    await weather.getByRole('button', { name: 'Osvježi vrijeme' }).click();
    await expect(weather.getByText('23,5 °C')).toBeVisible();
});

for (const input of ['mouse', 'touch']) {
    test.describe(`weather sheet with ${input}`, () => {
        test.use({
            hasTouch: input === 'touch',
            viewport: { width: 478, height: 1315 },
        });

        test('dragging the handle down closes the sheet', async ({
            mount,
            page,
        }) => {
            await page.clock.setFixedTime(new Date('2026-07-15T08:30:00Z'));
            await page.route('**/api/data/weather**', (route) =>
                route.fulfill({
                    json: route.request().url().includes('/now')
                        ? now
                        : {
                              items: [15, 16, 17].map((day) => ({
                                  ...sampleDay,
                                  date: `2026-07-${day}`,
                              })),
                              nextCursor: null,
                          },
                }),
            );
            await mount(
                <FarmAuthenticatedShellHarness>
                    <FarmWeather farms={[{ id: 1, name: 'Polje' }]} />
                </FarmAuthenticatedShellHarness>,
            );
            const trigger = page.getByRole('button', {
                name: /Vrijeme – Polje, 23,5 °C/,
            });
            if (input === 'touch') await trigger.tap();
            else await trigger.click();
            const sheet = page.getByRole('dialog', { name: 'Vrijeme' });
            await expect(
                sheet.getByRole('heading', { name: 'Sljedeći sati' }),
            ).toBeVisible();
            const handle = sheet.locator('[data-modal-drawer-handle]');
            await handle.click({ trial: true });
            const start = await handle.boundingBox();
            const bounds = await sheet.boundingBox();
            if (!start || !bounds)
                throw new Error('Expected the weather drawer and handle');
            const x = start.x + start.width / 2;
            const y = start.y + start.height / 2;
            const distance = bounds.height * 0.65;
            const expectMovement = () =>
                expect
                    .poll(async () => (await sheet.boundingBox())?.y)
                    .toBeGreaterThan(bounds.y + distance / 2);

            if (input === 'mouse') {
                await page.mouse.move(x, y);
                await page.mouse.down();
                await page.mouse.move(x, y + distance, { steps: 10 });
                await expectMovement();
                await page.mouse.up();
            } else {
                const touch = await page.context().newCDPSession(page);
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchStart',
                    touchPoints: [{ x, y }],
                });
                for (const fraction of [0.1, 0.25, 0.5, 0.75, 1]) {
                    await touch.send('Input.dispatchTouchEvent', {
                        type: 'touchMove',
                        touchPoints: [{ x, y: y + distance * fraction }],
                    });
                }
                await expectMovement();
                await touch.send('Input.dispatchTouchEvent', {
                    type: 'touchEnd',
                    touchPoints: [],
                });
                await touch.detach();
            }
            await expect(sheet).not.toBeVisible();
            await expect(trigger).toBeVisible();
        });
    });
}
