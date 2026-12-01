import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator } from '@playwright/test';
import { readColors } from './colorContrast';
import { OperationScheduleModalStory } from './OperationScheduleModalStory';

const phoneViewport = { height: 844, width: 390 };

function day(dialog: Locator, date: string) {
    return dialog.locator(`[data-game-calendar-day="${date}"]`);
}

test.beforeEach(async ({ page }) => {
    // The story seeds every query, so nothing may reach the API.
    await page.route('**/api/gredice/**', (route) => route.abort());
});

test('the local preview keeps the schedule open without submitting', async ({
    mount,
    page,
}) => {
    await mount(<OperationScheduleModalStory variant="plain" localPreview />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Okopavanje',
    });
    const note = dialog.getByRole('textbox', {
        name: /Napomena za vrtlara/,
    });
    await note.fill('Zadržana napomena');
    await dialog.getByRole('button', { name: 'Potvrdi', exact: true }).click();
    await expect(
        dialog.getByText('U pregledu se promjene ne spremaju.'),
    ).toBeVisible();
    await expect(note).toHaveValue('Zadržana napomena');
    await expect(page.locator('output')).toBeEmpty();
    await expect(page.getByTestId('close-count')).toHaveText('0');
});

test('the schedule modal is a game card with the operation, the picked day and the price', async ({
    mount,
    page,
}) => {
    await mount(<OperationScheduleModalStory variant="plain" />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Okopavanje',
    });
    const form = dialog.locator('[data-operation-schedule]');
    await expect(
        form.getByRole('heading', { name: 'Okopavanje' }),
    ).toBeVisible();
    await expect(form.getByText('Zakazivanje radnje')).toBeVisible();
    await expect(form.getByText('Gredica 1 · Polje 1')).toBeVisible();
    await expect(form.locator('header [data-game-medallion]')).toHaveCount(1);
    await expect(
        form.getByText('Rahlimo tlo oko biljke da lakše diše'),
    ).toBeVisible();

    // The confirm candy keeps its name; the price is set into it and the
    // picked day is its description.
    const confirm = form.getByRole('button', { name: 'Potvrdi', exact: true });
    await expect(confirm.locator('[data-operation-schedule-price]')).toHaveText(
        '1.20€',
    );
    await expect(confirm).toHaveAccessibleDescription(
        'Termin: ponedjeljak, 22. lipnja. Cijena: 1.20€.',
    );
    const slot = form.locator('[data-operation-schedule-slot]');
    await expect(slot).toContainText('ponedjeljak, 22. lipnja');
    await expect(day(dialog, '2026-06-22')).toHaveAttribute(
        'aria-pressed',
        'true',
    );

    await day(dialog, '2026-06-25').click();
    await expect(day(dialog, '2026-06-25')).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(day(dialog, '2026-06-22')).toHaveAttribute(
        'aria-pressed',
        'false',
    );
    await expect(slot).toContainText('četvrtak, 25. lipnja');
    await expect(confirm).toHaveAccessibleDescription(
        'Termin: četvrtak, 25. lipnja. Cijena: 1.20€.',
    );

    await confirm.click();
    await expect(page.locator('output')).toHaveText(
        '2026-06-25 | (bez napomene)',
    );
    await expect(page.getByTestId('close-count')).toHaveText('1');
    await expect(dialog).toHaveCount(0);
});

test('the help medallion explains scheduling', async ({ mount, page }) => {
    await mount(<OperationScheduleModalStory variant="plain" />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Okopavanje',
    });
    await dialog
        .getByRole('button', { name: 'Kako zakazujem radnju?' })
        .click();

    const tip = page.locator('[data-game-modal-help-tip]');
    await expect(tip).toContainText('najranije sutra, najkasnije za tri');
    await expect(tip).toContainText('Nakon potvrde radnja te čeka u košari.');
});

test('calendar days mark today, the picked day, days out of range and entries', async ({
    mount,
    page,
}) => {
    await mount(<OperationScheduleModalStory variant="plain" />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Okopavanje',
    });
    const calendar = dialog.locator('[data-game-calendar]');
    await expect(
        calendar.locator('[data-event-calendar-month="2026-06"]'),
    ).toContainText('lipanj 2026.');

    // Today is before the first day that can be picked.
    const today = day(dialog, '2026-06-21');
    await expect(today).toHaveAttribute('aria-current', 'date');
    await expect(today).toBeDisabled();
    await expect(day(dialog, '2026-06-11')).toBeDisabled();
    // A past day with an entry cannot be picked, but opens its details.
    await expect(day(dialog, '2026-06-18')).toBeEnabled();
    await expect(day(dialog, '2026-06-18')).not.toHaveAttribute(
        'data-selectable',
    );
    await expect(day(dialog, '2026-06-23')).toHaveAttribute(
        'data-selectable',
        'true',
    );

    await expect(
        calendar.locator('[data-event-calendar-tone="completed"]'),
    ).toHaveCount(3);
    await expect(
        day(dialog, '2026-06-24').locator(
            '[data-event-calendar-tone="scheduled"]',
        ),
    ).toHaveCount(1);
    await expect(
        day(dialog, '2026-06-27').locator('[data-event-calendar-tone="cart"]'),
    ).toHaveCount(1);
    await expect(
        day(dialog, '2026-06-22').locator(
            '[data-event-calendar-tone="preview"]',
        ),
    ).toHaveCount(1);

    const legend = calendar.locator('[data-game-calendar-legend]');
    await expect(legend.getByRole('listitem')).toHaveText([
        'Obavljeno',
        'Zakazano',
        'U košari',
        'Danas',
    ]);

    await day(dialog, '2026-06-18').click();
    const details = page.locator('[data-game-calendar-day-details]');
    await expect(details).toContainText('četvrtak, 18. lipnja');
    await expect(details).toContainText('Obavljeno · Gredica 1 › Polje 1');
    await expect(
        details.locator('[data-event-calendar-entry-visual]'),
    ).toBeVisible();
    // Opening the details of a day out of range does not pick it.
    await expect(day(dialog, '2026-06-22')).toHaveAttribute(
        'aria-pressed',
        'true',
    );
});

test('calendar days are one tab stop and arrow keys move between them', async ({
    mount,
    page,
}) => {
    await mount(<OperationScheduleModalStory variant="plain" />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Okopavanje',
    });
    const tabStops = dialog.locator('[data-game-calendar-day][tabindex="0"]');
    await expect(tabStops).toHaveCount(1);
    await expect(tabStops).toHaveAttribute(
        'data-game-calendar-day',
        '2026-06-22',
    );

    await day(dialog, '2026-06-22').focus();
    await page.keyboard.press('ArrowRight');
    await expect(day(dialog, '2026-06-23')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(day(dialog, '2026-06-30')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(day(dialog, '2026-06-30')).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(day(dialog, '2026-06-30')).toBeFocused();
    await expect(tabStops).toHaveCount(1);

    await page.keyboard.press('ArrowUp');
    await expect(day(dialog, '2026-06-23')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(day(dialog, '2026-06-22')).toBeFocused();
    // Days that cannot be focused are skipped: the 21st to the 19th.
    await page.keyboard.press('ArrowLeft');
    await expect(day(dialog, '2026-06-18')).toBeFocused();
    // The 11th is out of range and empty, so focus stays.
    await page.keyboard.press('ArrowUp');
    await expect(day(dialog, '2026-06-18')).toBeFocused();

    await page.keyboard.press('PageDown');
    await expect(
        dialog.locator('[data-event-calendar-month="2026-07"]'),
    ).toBeVisible();
    await expect(day(dialog, '2026-07-18')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(day(dialog, '2026-07-13')).toBeFocused();
    await page.keyboard.press('End');
    await expect(day(dialog, '2026-07-19')).toBeFocused();
    await page.keyboard.press('PageUp');
    await expect(
        dialog.locator('[data-event-calendar-month="2026-06"]'),
    ).toBeVisible();
    await expect(day(dialog, '2026-06-18')).toBeFocused();
});

test('a watering operation schedules on the watering calendar of the raised bed', async ({
    mount,
    page,
}) => {
    await mount(<OperationScheduleModalStory variant="watering" />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Površinsko zalijevanje gredice (20L)',
    });
    await expect(
        dialog.getByRole('heading', {
            exact: true,
            name: 'Površinsko zalijevanje gredice (20L)',
        }),
    ).toBeVisible();
    const calendar = dialog.locator('[data-watering-calendar]');
    await expect(calendar).toHaveAttribute('data-accent', 'blue');
    await expect(
        calendar.locator('[data-event-calendar-tone="completed"]'),
    ).toHaveCount(3);
    await expect(
        dialog.getByRole('button', { name: 'Potvrdi', exact: true }),
    ).toHaveAccessibleDescription(
        'Termin: ponedjeljak, 22. lipnja. Cijena: 0.50€.',
    );

    await calendar.getByRole('button', { name: 'Sljedeći mjesec' }).click();
    await day(dialog, '2026-07-01').click();
    await dialog.getByRole('button', { name: 'Potvrdi', exact: true }).click();
    await expect(page.locator('output')).toHaveText(
        '2026-07-01 | (bez napomene)',
    );
});

test('a harvest shows its plant removal note and a failed request stays open', async ({
    mount,
    page,
}) => {
    await mount(<OperationScheduleModalStory fail variant="bare" />);

    const dialog = page.getByRole('dialog', {
        name: 'Zakaži radnju: Berba plodova',
    });
    await expect(dialog.getByText(/Nakon ove berbe biljka/u)).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Potvrdi', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
        'Zakazivanje nije uspjelo. Pokušaj ponovno.',
    );
    await expect(
        dialog.getByRole('button', { name: 'Potvrdi', exact: true }),
    ).toBeEnabled();
});

for (const theme of ['light', 'dark']) {
    test(`schedule modal text stays readable on a phone in the ${theme} theme`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize(phoneViewport);
        if (theme === 'dark') {
            await page.evaluate(() =>
                document.documentElement.classList.add('dark'),
            );
        }
        await mount(<OperationScheduleModalStory fail variant="bare" />);

        const dialog = page.getByRole('dialog', {
            name: 'Zakaži radnju: Berba plodova',
        });
        const form = dialog.locator('[data-operation-schedule]');
        const note = form.getByRole('textbox', {
            name: 'Napomena za vrtlara (neobavezno)',
        });
        await note.fill('Molim provjerite listove.');
        await form
            .getByRole('button', { name: 'Potvrdi', exact: true })
            .click();
        await expect(form.getByRole('alert')).toBeVisible();

        const readable = [
            form.getByText('Zakazivanje radnje'),
            form.getByRole('heading', { name: 'Berba plodova' }),
            form.getByText('Gredica 1 · Polje 1'),
            form.getByText('Beremo zrele plodove'),
            form.getByText(/Nakon ove berbe biljka/u),
            form.locator('[data-event-calendar-month] p'),
            form.getByText('Pon', { exact: true }),
            form.locator('[data-game-calendar-legend]'),
            form.getByText('Napomena za vrtlara'),
            form.getByText('(neobavezno)'),
            note,
            form.getByRole('alert'),
            form.getByText('Termin', { exact: true }),
            form.getByText('ponedjeljak, 22. lipnja', { exact: true }),
        ];
        for (const text of readable) {
            const { contrast } = await readColors(text);
            expect(
                contrast,
                `contrast of ${text.toString()}`,
            ).toBeGreaterThanOrEqual(4.5);
        }

        if (theme === 'dark') {
            // Nothing glows white at night: the wells stay dark.
            for (const surface of [
                form.locator('[data-game-calendar]'),
                note,
            ]) {
                expect((await readColors(surface)).surface).toBeLessThan(0.1);
            }
        }

        // The note does not zoom iOS in, and every control can be tapped.
        await expect(note).toHaveCSS('font-size', '16px');
        const tappable = [
            form.getByRole('button', { name: 'Prethodni mjesec' }),
            form.getByRole('button', { name: 'Sljedeći mjesec' }),
            form.getByRole('button', { name: 'Odustani' }),
            form.getByRole('button', { name: 'Potvrdi', exact: true }),
        ];
        // Rounded: layout on a phone can leave a box a hair under 44 px.
        for (const control of tappable) {
            const box = await control.boundingBox();
            expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(44);
            expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
        }
        const dayBox = await day(dialog, '2026-06-23').boundingBox();
        const nextDayBox = await day(dialog, '2026-06-24').boundingBox();
        expect(dayBox?.width).toBeGreaterThanOrEqual(40);
        expect(dayBox?.height).toBeGreaterThanOrEqual(40);
        expect(
            (nextDayBox?.x ?? 0) - ((dayBox?.x ?? 0) + (dayBox?.width ?? 0)),
        ).toBeGreaterThanOrEqual(4);
    });
}
