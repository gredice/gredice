import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { readColors } from './colorContrast';
import { RaisedBedSensorHistoryFixture } from './RaisedBedSensorHistoryFixture';

const hourMs = 60 * 60 * 1000;

const sensors = [
    {
        type: 'soil_moisture',
        name: 'Vlažnost tla',
        value: '42',
        reading: 'Vlažnost tla: 42%',
    },
    {
        // Soil probes report in steps of 1/16 °C, and a frost reading is the
        // widest a soil temperature gets. The card rounds it to one decimal
        // in Croatian: a minus sign (U+2212) and a decimal comma.
        type: 'soil_temperature',
        name: 'Temperatura tla',
        value: '-12.4375',
        reading: 'Temperatura tla: \u221212,4°C',
    },
] as const;

const viewports = [
    { name: 'small phone', size: { width: 320, height: 640 } },
    { name: 'phone', size: { width: 360, height: 740 } },
    { name: 'desktop', size: { width: 1280, height: 800 } },
] as const;

/** Hourly readings over the chosen period, so every spot on the chart has one. */
async function stubSensorHistory(page: Page) {
    await page.route('**/api/gredice/**', async (route) => {
        if (route.request().method() !== 'GET') {
            return route.fulfill({ status: 405, json: {} });
        }
        const url = new URL(route.request().url());
        if (url.pathname.endsWith('/sensors')) {
            return route.fulfill({
                json: {
                    items: sensors.map((sensor) => ({
                        id: 31,
                        status: 'active',
                        type: sensor.type,
                        value: sensor.value,
                        updatedAt: new Date().toISOString(),
                    })),
                    nextCursor: null,
                },
            });
        }
        const sensor = sensors.find((candidate) =>
            url.pathname.endsWith(`/${candidate.type}`),
        );
        if (sensor) {
            const count = Number(url.searchParams.get('duration') ?? '3') * 24;
            const now = Date.now();
            return route.fulfill({
                json: {
                    id: 31,
                    type: sensor.type,
                    nextCursor: null,
                    items: Array.from({ length: count }, (_, index) => ({
                        timeStamp: new Date(
                            now - (count - 1 - index) * hourMs,
                        ).toISOString(),
                        valueSerialized: sensor.value,
                    })),
                },
            });
        }
        return route.fulfill({ status: 401, json: {} });
    });
}

/** Colours of the game card tokens in the current theme. */
async function readGameCardTokens(page: Page) {
    return page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.backgroundColor = 'hsl(var(--background))';
        probe.style.borderColor = 'hsl(var(--tertiary))';
        probe.style.color = 'hsl(var(--foreground))';
        document.body.append(probe);
        const style = getComputedStyle(probe);
        const tokens = {
            background: style.backgroundColor,
            rim: style.borderTopColor,
            ink: style.color,
        };
        probe.remove();
        return tokens;
    });
}

for (const viewport of viewports) {
    test.describe(`on a ${viewport.name}`, () => {
        test.use({ viewport: viewport.size });

        for (const theme of ['light', 'dark'] as const) {
            for (const sensor of sensors) {
                test(`the ${sensor.type} chart tooltip is a readable game card in the ${theme} theme`, async ({
                    mount,
                    page,
                }) => {
                    // Recharts slides the tooltip in from the chart's corner;
                    // with reduced motion it stands where it settles, so the
                    // clipping check below measures the card the player sees.
                    await page.emulateMedia({ reducedMotion: 'reduce' });
                    await stubSensorHistory(page);
                    if (theme === 'dark') {
                        await page.evaluate(() =>
                            document.documentElement.classList.add('dark'),
                        );
                    }
                    await mount(<RaisedBedSensorHistoryFixture />);
                    await page
                        .getByRole('button', { name: new RegExp(sensor.name) })
                        .click();
                    const dialog = page.getByRole('dialog');
                    await expect(dialog.getByRole('status')).toBeEmpty();

                    const chart = dialog.getByRole('application');
                    const reading = dialog.getByText(sensor.reading, {
                        exact: true,
                    });
                    // Near the newest readings, where the tooltip has to stay
                    // inside the chart's right edge. The first hover can come
                    // before the chart answers, so measure and move again
                    // until it does.
                    await expect(async () => {
                        await chart.scrollIntoViewIfNeeded();
                        const chartBox = await chart.boundingBox();
                        if (!chartBox) {
                            throw new Error('The sensor chart has no box');
                        }
                        await page.mouse.move(
                            chartBox.x + chartBox.width * 0.85,
                            chartBox.y + chartBox.height * 0.4,
                        );
                        await page.mouse.move(
                            chartBox.x + chartBox.width * 0.9,
                            chartBox.y + chartBox.height * 0.4,
                        );
                        await expect(reading).toBeVisible({ timeout: 1000 });
                    }).toPass();
                    const readingColors = await readColors(reading);
                    expect
                        .soft(readingColors.contrast, 'reading contrast')
                        .toBeGreaterThanOrEqual(4.5);

                    const tooltip = dialog.locator('[data-game-chart-tooltip]');
                    await expect(tooltip).toBeVisible();
                    await expect(tooltip).toContainText(sensor.reading);
                    const time = tooltip.getByText(
                        /^\d{1,2}\. \p{L}+\.? \d{2}:\d{2}$/u,
                    );
                    await expect(time).toBeVisible();
                    const timeColors = await readColors(time);
                    expect
                        .soft(timeColors.contrast, 'date and time contrast')
                        .toBeGreaterThanOrEqual(4.5);

                    // The cream game card: theme background and ink, a 3 px
                    // tertiary rim with a 6 px bottom and 22 px corners.
                    const tokens = await readGameCardTokens(page);
                    const card = await tooltip.evaluate((element) => {
                        const style = getComputedStyle(element);
                        return {
                            background: style.backgroundColor,
                            ink: style.color,
                            rim: style.borderTopColor,
                            rimBottom: style.borderBottomColor,
                            rimWidth: style.borderTopWidth,
                            rimBottomWidth: style.borderBottomWidth,
                            radius: style.borderTopLeftRadius,
                        };
                    });
                    expect(card).toEqual({
                        background: tokens.background,
                        ink: tokens.ink,
                        rim: tokens.rim,
                        rimBottom: tokens.rim,
                        rimWidth: '3px',
                        rimBottomWidth: '6px',
                        radius: '22px',
                    });

                    // Nothing in the modal cuts the card off: every element
                    // up to the dialog that clips holds the whole card, and so
                    // does the screen.
                    const clipping = await tooltip.evaluate((element) => {
                        const box = element.getBoundingClientRect();
                        const holds = (outer: {
                            top: number;
                            right: number;
                            bottom: number;
                            left: number;
                        }) =>
                            box.top >= outer.top - 0.5 &&
                            box.left >= outer.left - 0.5 &&
                            box.bottom <= outer.bottom + 0.5 &&
                            box.right <= outer.right + 0.5;
                        const clippedBy: string[] = [];
                        for (
                            let node = element.parentElement;
                            node;
                            node = node.parentElement
                        ) {
                            const style = getComputedStyle(node);
                            const clips = [
                                style.overflowX,
                                style.overflowY,
                            ].some((overflow) => overflow !== 'visible');
                            if (clips && !holds(node.getBoundingClientRect())) {
                                clippedBy.push(
                                    `${node.tagName.toLowerCase()}.${node.className}`,
                                );
                            }
                            if (node.getAttribute('role') === 'dialog') {
                                break;
                            }
                        }
                        return {
                            clippedBy,
                            onScreen: holds({
                                top: 0,
                                left: 0,
                                bottom: window.innerHeight,
                                right: window.innerWidth,
                            }),
                        };
                    });
                    expect(clipping).toEqual({ clippedBy: [], onScreen: true });
                });
            }
        }
    });
}
