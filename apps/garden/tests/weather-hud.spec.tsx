import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { TimeOfDayVisualization } from '../../../packages/game/src/hud/components/TimeOfDayVisualization';
import { settleMotion } from './motionTestSupport';
import { WeatherHudStory } from './WeatherHudStory';

const DESKTOP_VIEWPORT = { width: 770, height: 610 };
const MOBILE_VIEWPORT = { width: 320, height: 568 };
const LAYOUT_EDGE_TOLERANCE_PX = 8;
const MARKER_EDGE_TOLERANCE_PX = 2;

async function expectWeatherTimeVisualizationWithinViewport(
    page: Page,
    viewport: { width: number; height: number },
) {
    await expect(page.getByTitle('Doba dana')).toHaveCount(0);
    await page.getByTitle('Vrijeme', { exact: true }).click();

    const popover = page.locator('[data-weather-details="true"]');
    const timeOfDayDetails = page.locator('[data-time-of-day-details="true"]');
    await expect(popover).toBeVisible();
    await expect(timeOfDayDetails).toBeVisible();
    // The popup grows out of the chip; measure it once it has settled.
    await settleMotion(page.locator('body'));

    const popoverBox = await popover.boundingBox();
    const timeOfDayDetailsBox = await timeOfDayDetails.boundingBox();
    expect(popoverBox).not.toBeNull();
    expect(timeOfDayDetailsBox).not.toBeNull();
    expect(popoverBox?.x ?? 0).toBeGreaterThanOrEqual(0);
    expect((popoverBox?.x ?? 0) + (popoverBox?.width ?? 0)).toBeLessThanOrEqual(
        viewport.width,
    );
    expect(timeOfDayDetailsBox?.x ?? 0).toBeGreaterThanOrEqual(
        (popoverBox?.x ?? 0) - LAYOUT_EDGE_TOLERANCE_PX,
    );
    expect(
        (timeOfDayDetailsBox?.x ?? 0) + (timeOfDayDetailsBox?.width ?? 0),
    ).toBeLessThanOrEqual(
        (popoverBox?.x ?? 0) +
            (popoverBox?.width ?? 0) +
            LAYOUT_EDGE_TOLERANCE_PX,
    );

    const visualization = page.locator('[data-time-of-day-visualization]');
    const visualizationBox = await visualization.boundingBox();
    expect(visualizationBox).not.toBeNull();
    expect(
        Math.abs((visualizationBox?.x ?? 0) - (timeOfDayDetailsBox?.x ?? 0)),
    ).toBeLessThanOrEqual(LAYOUT_EDGE_TOLERANCE_PX);
    expect(
        Math.abs(
            (visualizationBox?.width ?? 0) - (timeOfDayDetailsBox?.width ?? 0),
        ),
    ).toBeLessThanOrEqual(LAYOUT_EDGE_TOLERANCE_PX);

    const pageWidth = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(pageWidth.scrollWidth).toBeLessThanOrEqual(
        pageWidth.clientWidth + 1,
    );
}

test('weather popover includes time of day on desktop', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory />);

    await expectWeatherTimeVisualizationWithinViewport(page, DESKTOP_VIEWPORT);

    const popoverBox = await page
        .locator('[data-weather-details="true"]')
        .boundingBox();
    expect(popoverBox?.width ?? 0).toBeGreaterThan(360);
});

test('the transparent space beside the weather card lets garden presses through', async ({
    mount,
    page,
}) => {
    await mount(<WeatherHudStory />);
    await page.getByTitle('Vrijeme', { exact: true }).click();
    const card = page.locator('[data-weather-details]');
    await expect(card).toBeVisible();
    await settleMotion(page.locator('body'));
    const outside = await card.evaluate((element) => {
        const { left, top } = element.getBoundingClientRect();
        const target = document.elementFromPoint(left - 32, top + 64);
        return {
            x: left - 32,
            y: top + 64,
            intercepted: element.parentElement?.parentElement?.contains(target),
        };
    });
    expect(outside.intercepted).toBe(false);
    await page.mouse.click(outside.x, outside.y);
    await expect(card).toHaveCount(0);
});

test('weather history loads only when the graph opens', async ({
    mount,
    page,
}) => {
    let historyRequests = 0;
    await page.route(
        /\/api\/data\/weather\/history(?:\/range)?(?:\?|$)/,
        (route) => {
            historyRequests++;
            const isRange = new URL(route.request().url()).pathname.endsWith(
                '/range',
            );
            return route.fulfill({
                json: isRange
                    ? { from: null, to: null }
                    : { items: [], nextCursor: null },
                headers: { 'access-control-allow-origin': '*' },
            });
        },
    );
    await mount(<WeatherHudStory />);
    await page.getByTitle('Vrijeme', { exact: true }).click();

    const graph = page.getByRole('button', { name: 'Graf' });
    const dateRange = page.getByRole('button', { name: 'Odaberi raspon' });
    await graph.focus();
    await expect(dateRange).toHaveCount(0);
    expect(historyRequests).toBe(0);

    const details = page.locator('[data-weather-details="true"]');
    await settleMotion(page.locator('body'));
    const narrow = await details.evaluate((card) => {
        const { width, right } = card.getBoundingClientRect();
        return { width, right };
    });
    await graph.press('Enter');
    // Freeze the actual animation to check its geometry, including the
    // shadow and the two edges. The positioner should already be full size.
    const frames = await details.evaluate((card) => {
        const panel = card.parentElement;
        const animation = card
            .getAnimations()
            .find(
                (item) =>
                    item instanceof CSSAnimation &&
                    item.animationName.includes('weather-panel-widen'),
            );
        if (!panel || !animation?.effect)
            throw new Error('Expected the graph to widen');
        const duration = Number(animation.effect.getComputedTiming().duration);
        animation.pause();
        const samples = [0, 0.25, 1].map((progress) => {
            animation.currentTime = duration * progress;
            const rect = card.getBoundingClientRect();
            const style = getComputedStyle(card);
            return {
                width: rect.width,
                right: rect.right,
                panelWidth: panel.offsetWidth,
                border: style.borderLeftWidth,
                shadow: style.boxShadow,
                clip: getComputedStyle(panel).clipPath,
            };
        });
        animation.play();
        return samples;
    });
    const [start, middle, end] = frames;
    expect(start.width).toBeCloseTo(narrow.width, 0);
    expect(middle.width).toBeGreaterThan(start.width);
    expect(end.width).toBeGreaterThan(middle.width);
    for (const frame of frames) {
        expect(frame.right).toBeCloseTo(narrow.right, 0);
        expect(frame.panelWidth).toBeCloseTo(end.width, 0);
        expect(frame.shadow).not.toBe('none');
        expect(frame.border).not.toBe('0px');
        expect(frame.clip).toBe('none');
    }
    await expect(dateRange).toBeVisible();
    await expect.poll(() => historyRequests).toBeGreaterThan(0);
});

test('Graf takes its final width immediately under reduced motion', async ({
    mount,
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route(/\/api\/data\/weather\/history/, (route) =>
        route.fulfill({ json: { items: [] } }),
    );
    await mount(<WeatherHudStory />);
    await page.getByTitle('Vrijeme', { exact: true }).click();
    const card = page.locator('[data-weather-details]');
    await page.getByRole('button', { name: 'Graf' }).click();
    await expect(card).toHaveAttribute('data-weather-view', 'graph');
    expect(await card.evaluate((node) => node.getAnimations().length)).toBe(0);
});

test('the weather card is one button without a clock', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory />);

    await expect(page.locator('[data-hud-clock="true"]')).toHaveCount(0);
    await expect(page.getByRole('button')).toHaveCount(1);
    await expect(
        page.getByRole('button', { name: /^Vrijeme: .*20\.0 °C/ }),
    ).toBeVisible();
});

test('weather and forecast surfaces expose contextual Suncokret triggers', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory />);

    await page.getByTitle('Vrijeme', { exact: true }).click();
    const details = page.locator('[data-weather-details="true"]');
    await expect(details).toHaveAttribute('data-weather-view', 'current');
    await expect(
        page.getByRole('button', {
            name: 'Pitaj Suncokreta o trenutnom vremenu',
        }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Prognoza', exact: true }).click();
    await expect(details).toHaveAttribute('data-weather-view', 'forecast');
    await expect(details).toHaveCount(1);
    await expect(
        page.getByRole('button', {
            name: 'Pitaj Suncokreta o vremenskoj prognozi',
        }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Sada', exact: true }).click();
    await expect(details).toHaveAttribute('data-weather-view', 'current');
});

test('weather and forecast omit chat triggers when chat is unavailable', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory chatEnabled={false} />);

    await page.getByTitle('Vrijeme', { exact: true }).click();
    const details = page.locator('[data-weather-details="true"]');
    await expect(details).toHaveAttribute('data-weather-view', 'current');
    await expect(
        page.getByRole('button', { name: /Pitaj Suncokreta/ }),
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Prognoza', exact: true }).click();
    await expect(details).toHaveAttribute('data-weather-view', 'forecast');
    await expect(
        page.getByRole('button', { name: /Pitaj Suncokreta/ }),
    ).toHaveCount(0);
});

test('the weather panel closes on Escape and reopens on the weather now', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory />);

    const trigger = page.getByTitle('Vrijeme', { exact: true });
    await trigger.click();
    await page.getByRole('button', { name: 'Prognoza', exact: true }).click();
    await page.keyboard.press('Escape');

    const details = page.locator('[data-weather-details="true"]');
    await expect(details).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(details).toHaveAttribute('data-weather-view', 'current');
});

for (const viewport of [DESKTOP_VIEWPORT, MOBILE_VIEWPORT]) {
    test(`the weather now keeps rain, snow and wind tiles in one row at ${viewport.width.toString()} px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(viewport);
        await mount(<WeatherHudStory />);
        await page.getByTitle('Vrijeme', { exact: true }).click();

        const details = page.locator('[data-weather-details="true"]');
        await expect(details).toHaveAttribute('data-weather-view', 'current');
        const tiles = details.locator('[data-weather-stat]');
        await expect(tiles).toHaveCount(3);

        // No rain or snow today: a dash on screen, read out in words.
        const rain = details.locator('[data-weather-stat="Padaline"]');
        const snow = details.locator('[data-weather-stat="Snijeg"]');
        const wind = details.locator('[data-weather-stat="Vjetar"]');
        await expect(rain).toHaveText(/Padaline.*Bez padalina/);
        await expect(snow).toHaveText(/Snijeg.*Bez snijega/);
        await expect(wind).not.toContainText('Bez vjetra');

        const boxes = await Promise.all(
            [rain, snow, wind].map((tile) => tile.boundingBox()),
        );
        const [rainBox, snowBox, windBox] = boxes;
        if (!rainBox || !snowBox || !windBox) {
            throw new Error('Expected the three weather tiles');
        }
        // One row of equal tiles: wind no longer stretches across the panel.
        expect(Math.abs(rainBox.y - windBox.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(snowBox.y - windBox.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(rainBox.width - windBox.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(rainBox.height - windBox.height)).toBeLessThanOrEqual(
            1,
        );
        const panelBox = await details.boundingBox();
        expect(windBox.x + windBox.width).toBeLessThanOrEqual(
            (panelBox?.x ?? 0) + (panelBox?.width ?? 0),
        );
    });
}

test('with only a forecast the card shows today and opens the forecast', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory forecastOnly />);

    const trigger = page.getByTitle('Vrijeme', { exact: true });
    await expect(trigger).toContainText('Prognoza');
    await expect(trigger).toContainText('24° / 13°');
    await trigger.click();

    const details = page.locator('[data-weather-details="true"]');
    await expect(details).toHaveAttribute('data-weather-view', 'forecast');
    await expect(
        details.locator('[data-weather-forecast-today="true"]'),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Sada', exact: true }),
    ).toHaveCount(0);
});

test('weather popover time of day fits on narrow mobile viewports', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mount(<WeatherHudStory />);

    await expectWeatherTimeVisualizationWithinViewport(page, MOBILE_VIEWPORT);

    const popoverBox = await page
        .locator('[data-weather-details="true"]')
        .boundingBox();
    expect(popoverBox?.width ?? 0).toBeLessThanOrEqual(
        MOBILE_VIEWPORT.width - 16 + 1,
    );
});

test('forecast popover scrolls within desktop viewport with time of day', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await mount(<WeatherHudStory />);

    await page.getByTitle('Vrijeme', { exact: true }).click();
    await page.getByRole('button', { name: 'Prognoza', exact: true }).click();
    await page.getByRole('button', { name: 'Svi dani' }).click();

    const details = page.locator('[data-weather-details="true"]');
    await expect(details).toBeVisible();
    await expect(
        details.locator('[data-time-of-day-details="true"]'),
    ).toBeVisible();
    // The forecast slides in; measure it once it has settled.
    await settleMotion(details);

    const detailsBox = await details.boundingBox();
    expect(detailsBox).not.toBeNull();
    expect(detailsBox?.height ?? 0).toBeLessThanOrEqual(
        DESKTOP_VIEWPORT.height - 48,
    );

    const timeOfDayDetailsBox = await details
        .locator('[data-time-of-day-details="true"]')
        .boundingBox();
    const visualizationBox = await details
        .locator('[data-time-of-day-visualization]')
        .boundingBox();
    expect(timeOfDayDetailsBox).not.toBeNull();
    expect(visualizationBox).not.toBeNull();
    expect(
        Math.abs((visualizationBox?.x ?? 0) - (timeOfDayDetailsBox?.x ?? 0)),
    ).toBeLessThanOrEqual(LAYOUT_EDGE_TOLERANCE_PX);
    expect(
        Math.abs(
            (visualizationBox?.width ?? 0) - (timeOfDayDetailsBox?.width ?? 0),
        ),
    ).toBeLessThanOrEqual(LAYOUT_EDGE_TOLERANCE_PX);

    const scrollStats = await page
        .locator('[data-weather-details-scroll="true"]')
        .evaluate((element) => ({
            clientHeight: element.clientHeight,
            scrollHeight: element.scrollHeight,
        }));
    expect(scrollStats.scrollHeight).toBeGreaterThan(scrollStats.clientHeight);
});

for (const timeOfDay of [0, 1]) {
    test(`compact time of day keeps the endpoint marker inside the clipped band at ${timeOfDay}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 320, height: 180 });

        await mount(
            <div
                className="w-[280px] overflow-hidden"
                data-testid="clipped-band"
            >
                <TimeOfDayVisualization compact timeOfDay={timeOfDay} />
            </div>,
        );

        const bandBox = await page.getByTestId('clipped-band').boundingBox();
        const markerBox = await page
            .locator('[data-time-of-day-marker="true"]')
            .boundingBox();

        expect(bandBox).not.toBeNull();
        expect(markerBox).not.toBeNull();
        expect(markerBox?.x ?? 0).toBeGreaterThanOrEqual(
            (bandBox?.x ?? 0) - MARKER_EDGE_TOLERANCE_PX,
        );
        expect(
            (markerBox?.x ?? 0) + (markerBox?.width ?? 0),
        ).toBeLessThanOrEqual(
            (bandBox?.x ?? 0) +
                (bandBox?.width ?? 0) +
                MARKER_EDGE_TOLERANCE_PX,
        );
    });
}

test('weather warnings are grouped and scroll within the mobile popover', async ({
    mount,
    page,
}) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await mount(<WeatherHudStory withAlerts />);

    await page.getByTitle('Vrijeme', { exact: true }).click();

    const details = page.locator('[data-weather-details="true"]');
    await expect(details).toBeVisible();
    await expect(
        page.getByRole('button', {
            name: /Žuto upozorenje za grmljavinsku oluju.*2 razdoblja/,
        }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', {
            name: /Narančasto upozorenje za kišu.*1 razdoblje/,
        }),
    ).toBeVisible();
    await expect(page.getByText('Udar vjetra u srijedu')).toBeVisible();
    await expect(page.getByText('Udar vjetra u četvrtak')).toBeVisible();
    await expect(page.getByText('Obilna kiša u petak.')).toBeHidden();

    const detailsBox = await details.boundingBox();
    expect(detailsBox).not.toBeNull();
    expect(detailsBox?.height ?? 0).toBeLessThanOrEqual(
        MOBILE_VIEWPORT.height - 48,
    );

    const scrollStats = await page
        .locator('[data-weather-details-scroll="true"]')
        .evaluate((element) => ({
            clientHeight: element.clientHeight,
            scrollHeight: element.scrollHeight,
        }));
    expect(scrollStats.scrollHeight).toBeGreaterThan(scrollStats.clientHeight);
});
