import { expect, test } from '@playwright/experimental-ct-react';
import { WateringOperationsCalendar } from '../../../packages/game/src/hud/raisedBed/WateringOperationsCalendar';
import type { WateringCalendarEntry } from '../../../packages/game/src/hud/raisedBed/wateringCalendarModel';

const wateringEntries: WateringCalendarEntry[] = [
    {
        id: 'today',
        date: '2026-06-18T08:00:00.000Z',
        label: 'Današnje zalijevanje',
        source: 'completed',
        weight: 30,
    },
    {
        id: 'upcoming',
        date: '2026-06-22T08:00:00.000Z',
        label: 'Sljedeće zalijevanje',
        source: 'scheduled',
        weight: 18,
    },
    {
        id: 'preview',
        date: '2026-06-23T08:00:00.000Z',
        label: 'Novi termin zalijevanja',
        source: 'preview',
        weight: 24,
    },
];

/** Night colours of the calendar's pieces, from the GAME_ART.md roles. */
const nightWater = 'rgb(53, 180, 255)';
const nightSunflower = 'rgb(255, 179, 0)';
const grassCandyInk = 'rgb(22, 59, 6)';
const transparent = 'rgba(0, 0, 0, 0)';

test('watering calendar keeps the header quiet and gives today a sunflower ring at night', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await mount(
        <WateringOperationsCalendar
            entries={wateringEntries}
            referenceDate={new Date('2026-06-18T12:00:00.000Z')}
        />,
    );

    await expect(page.locator('[data-watering-calendar]')).toBeVisible();
    await expect(page.getByText('Kalendar zalijevanja')).toHaveCount(0);

    await expect
        .poll(async () =>
            (
                await page
                    .locator('[data-event-calendar-month="2026-06"]')
                    .locator('div')
                    .first()
                    .textContent()
            )?.trim(),
        )
        .toContain('lipanj 2026.');
    const today = page.locator(
        'button:has([data-event-calendar-today-marker]):has([data-event-calendar-marker])',
    );
    await expect(today).toHaveCount(1);
    await expect(today).toHaveAttribute('aria-current', 'date');
    // Today wears a sunflower ring instead of a white disc.
    expect(
        await today.evaluate(
            (element) => getComputedStyle(element, '::after').borderTopColor,
        ),
    ).toBe(nightSunflower);
    await expect(today).toHaveCSS('background-color', transparent);

    // A done watering is a filled water dot, a planned one a hollow ring.
    const completedMarker = page.locator(
        '[data-event-calendar-tone="completed"]',
    );
    await expect(completedMarker).toHaveCSS('background-color', nightWater);

    const scheduledMarker = page.locator(
        '[data-event-calendar-tone="scheduled"]',
    );
    await expect(scheduledMarker).toHaveCSS('background-color', transparent);
    await expect(scheduledMarker).toHaveCSS(
        'box-shadow',
        `${nightWater} 0px 0px 0px 2px inset`,
    );
    await expect(scheduledMarker).toHaveCSS('height', '8px');
    await expect(scheduledMarker).toHaveCSS('width', '8px');

    await expect(
        page.locator('[data-event-calendar-tone="preview"]'),
    ).toHaveCSS('background-color', nightWater);

    // The legend names only the markers on the calendar, then today.
    await expect(
        page.locator('[data-game-calendar-legend]').getByRole('listitem'),
    ).toHaveText(['Obavljeno', 'Zakazano', 'Danas']);
});

test('watering calendar keeps edit selection distinct from today in dark mode', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await mount(
        <WateringOperationsCalendar
            entries={wateringEntries}
            maxSelectableDate={new Date('2026-06-30T12:00:00.000Z')}
            minSelectableDate={new Date('2026-06-01T12:00:00.000Z')}
            onDateSelect={() => undefined}
            referenceDate={new Date('2026-06-18T12:00:00.000Z')}
            selectedDate={new Date('2026-06-22T12:00:00.000Z')}
        />,
    );

    const today = page.locator(
        'button:has([data-event-calendar-today-marker="true"])',
    );
    const selected = page.locator('[data-event-calendar-selected="true"]');

    // The picked day is a grass candy; today stays a socket with its ring.
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(selected).toHaveAttribute('data-tone', 'grass');
    await expect(selected).toHaveCSS('color', grassCandyInk);
    await expect(selected).toHaveCSS('border-bottom-width', '4px');
    await expect(today).toHaveAttribute('aria-pressed', 'false');
    await expect(today).not.toHaveAttribute('data-tone');
    await expect(today).not.toHaveCSS('color', grassCandyInk);
    expect(
        await today.evaluate(
            (element) => getComputedStyle(element, '::after').borderTopColor,
        ),
    ).toBe(nightSunflower);
});

test('watering calendar opens day details on mobile tap', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 720 });
    await mount(
        <WateringOperationsCalendar
            entries={wateringEntries}
            referenceDate={new Date('2026-06-18T12:00:00.000Z')}
        />,
    );

    await page.getByRole('button', { name: /Sljedeće zalijevanje/ }).click();

    // The legend names "Zakazano" too, so read the day's details card.
    const details = page.locator('[data-game-calendar-day-details]');
    await expect(details.getByText('Sljedeće zalijevanje')).toBeVisible();
    await expect(details.getByText('Zakazano', { exact: true })).toBeVisible();
    await expect(page.getByText(/18 min/)).toHaveCount(0);
});
