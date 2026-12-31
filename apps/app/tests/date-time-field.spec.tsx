import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { DateTimeFieldHarness } from '../playwright/DateTimeFieldHarness';

test.use({ timezoneId: 'Europe/Zagreb' });

// The computer decides whether the day or the month comes first. These tests
// type with the keyboard, so both are always the same number.
const saved = '2026-11-11T07:00:42.123Z';

/** What the form would send, also when it saves by itself. */
const moment = (page: Page) => page.locator('input[name="startAt"]');

async function clearInPicker(page: Page) {
    await page.keyboard.press('Alt+ArrowDown');
    // The clear button follows the calendar.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
}

async function clearPartByPart(page: Page) {
    const field = page.getByLabel('Početak');

    await page.keyboard.press('Backspace');
    while (await field.evaluate((input) => input.matches(':invalid'))) {
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Backspace');
    }
}

test('a digit too many does not get into the year', async ({ mount, page }) => {
    await mount(<DateTimeFieldHarness defaultValue={saved} />);

    await page.getByLabel('Početak').focus();
    await page.keyboard.type('121220266');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Poslano')).toHaveText(/^2026-12-12T/);
});

test('a time that is no moment is sent as typed, not as an empty field', async ({
    mount,
    page,
}) => {
    await mount(<DateTimeFieldHarness max="20300-01-01T00:00" />);

    await page.getByLabel('Početak').fill('20266-12-28T08:00');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.getByLabel('Poslano')).toHaveText('20266-12-28T08:00');
});

test('a year of two digits is refused and does not replace the last moment', async ({
    mount,
    page,
}) => {
    await mount(<DateTimeFieldHarness defaultValue={saved} />);

    await page.getByLabel('Početak').focus();
    await page.keyboard.type('121226');
    await expect(page.getByLabel('Početak')).toHaveValue('0026-12-12T08:00');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.getByLabel('Početak')).toBeFocused();
    await expect(page.getByLabel('Poslano')).toBeEmpty();
    // 12 December was already complete with the old year.
    await expect(moment(page)).toHaveValue('2026-12-12T07:00:00.000Z');
});

test('a date with a part missing is refused and does not count as emptied', async ({
    mount,
    page,
}) => {
    await mount(<DateTimeFieldHarness defaultValue={saved} />);

    await page.getByLabel('Početak').focus();
    await page.keyboard.press('Backspace');
    await expect(page.getByLabel('Početak')).toHaveValue('');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.getByLabel('Početak')).toBeFocused();
    await expect(page.getByLabel('Poslano')).toBeEmpty();
    await expect(page.getByLabel('Promjena')).toHaveText('bez promjene');
    await expect(moment(page)).toHaveValue(saved);

    await page.keyboard.type('11');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.getByLabel('Poslano')).toHaveText(saved);
});

for (const { way, empty, send } of [
    {
        way: 'the clear button of the browser',
        empty: clearInPicker,
        send: (page: Page) => page.keyboard.press('Enter'),
    },
    {
        way: 'the clear button after a part was removed',
        empty: async (page: Page) => {
            await page.keyboard.press('Backspace');
            await clearInPicker(page);
        },
        send: (page: Page) => page.keyboard.press('Enter'),
    },
    {
        way: 'Backspace, part by part',
        empty: clearPartByPart,
        send: (page: Page) =>
            page.getByRole('button', { name: 'Spremi' }).click(),
    },
]) {
    test(`a field emptied with ${way} is sent empty`, async ({
        mount,
        page,
    }) => {
        await mount(<DateTimeFieldHarness defaultValue={saved} />);

        await page.getByLabel('Početak').focus();
        await empty(page);
        await expect(page.getByLabel('Početak')).toHaveValue('');
        await send(page);
        await expect(page.getByLabel('Poslano')).toHaveText('prazno');
        await expect(page.getByLabel('Promjena')).toHaveText('prazno');
    });
}
