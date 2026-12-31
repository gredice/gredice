import { expect, test } from '@playwright/experimental-ct-react';
import { ButtonDefaultTypeHarness } from '../playwright/ButtonDefaultTypeHarness';
import { ConfirmActionButtonHarness } from '../playwright/ConfirmActionButtonHarness';
import { DateTimeFieldHarness } from '../playwright/DateTimeFieldHarness';
import { SubmitButtonHarness } from '../playwright/SubmitButtonHarness';
import { UnsavedChangesGuardHarness } from '../playwright/UnsavedChangesGuardHarness';

test('only a button typed as submit sends its form', async ({
    mount,
    page,
}) => {
    await mount(<ButtonDefaultTypeHarness />);
    const sent = page.locator('output');

    await page.getByRole('button', { name: 'Odustani' }).click();
    await page.getByRole('button', { name: 'Ukloni stavku' }).click();
    await expect(sent).toHaveText('0');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(sent).toHaveText('1');
});

test('a double click sends the form once and marks the pressed button', async ({
    mount,
    page,
}) => {
    await mount(<SubmitButtonHarness />);

    await page.getByRole('button', { name: 'Odbij' }).dblclick();
    await expect(
        page.getByRole('button', { name: 'Odbijanje…' }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Odobri', exact: true }),
    ).toBeDisabled();
    await expect(page.getByRole('status').last()).toHaveText('ne');

    await page.getByRole('button', { name: 'Obriši' }).dblclick();
    await expect(
        page.getByRole('button', { name: 'Brisanje…' }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Odbij', exact: true }),
    ).toBeDisabled();
    await expect(page.getByRole('status').last()).toHaveText('ne, obriši');
    await expect(page.getByRole('button', { name: 'Obriši' })).toBeEnabled();
});

test('an action that needs confirming runs once and only after "yes"', async ({
    mount,
    page,
}) => {
    await mount(<ConfirmActionButtonHarness />);
    const runs = page.locator('output');
    // The spinner adds its own label in front while the action runs.
    const trigger = page.getByRole('button', { name: /Obriši$/ });

    await trigger.click();
    const dialog = page.getByRole('alertdialog', {
        name: 'Obrisati zalihu „Sjeme”?',
    });
    await expect(dialog).toContainText('Obrisat će se i 48 artikala.');
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(runs).toHaveText('pokrenuto 0, spremljeno 0');

    await trigger.click();
    // The second click lands on the closing dialog.
    await dialog.getByRole('button', { name: 'Obriši zalihu' }).dblclick();
    await expect(trigger).toBeDisabled();
    await expect(trigger).toBeEnabled();
    await expect(runs).toHaveText('pokrenuto 1, spremljeno 0');
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('confirming with Enter does not save the form around the dialog', async ({
    mount,
    page,
}) => {
    await mount(<ConfirmActionButtonHarness expectedConfirm="Sjeme" />);

    await page.getByRole('button', { name: 'Obriši', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByLabel('Upiši naziv').fill('Sje');
    await dialog.getByLabel('Upiši naziv').press('Enter');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Upiši naziv').fill('Sjeme');
    await dialog.getByLabel('Upiši naziv').press('Enter');

    await expect(page.locator('output')).toHaveText(
        'pokrenuto 1, spremljeno 0',
    );
});

for (const [outcome, text] of [
    ['refused', 'Zaliha se koristi.'],
    ['broken', 'Zaliha nije obrisana.'],
] as const) {
    test(`a confirmed action that is ${outcome} says so on the page`, async ({
        mount,
        page,
    }) => {
        await mount(<ConfirmActionButtonHarness outcome={outcome} />);

        await page.getByRole('button', { name: 'Obriši', exact: true }).click();
        await page.getByRole('button', { name: 'Obriši zalihu' }).click();

        await expect(page.getByRole('alert')).toHaveText(text);
        await expect(
            page.getByRole('button', { name: 'Obriši', exact: true }),
        ).toBeEnabled();
    });
}

test('a redirect after a confirmed action opens its page and is not a failure', async ({
    mount,
    page,
}) => {
    await mount(<ConfirmActionButtonHarness outcome="redirected" />);

    await page.getByRole('button', { name: 'Obriši', exact: true }).click();
    await page.getByRole('button', { name: 'Obriši zalihu' }).click();

    await expect(page.getByText('Next.js: NEXT_REDIRECT')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the focus returns to the button after the action, unless the admin has moved on', async ({
    mount,
    page,
}) => {
    // Long enough for the dialog to close while the button is still disabled.
    await mount(
        <ConfirmActionButtonHarness actionTime={1000} outcome="refused" />,
    );
    const trigger = page.getByRole('button', { name: /Obriši$/ });
    const confirm = page.getByRole('button', { name: 'Obriši zalihu' });
    const note = page.getByLabel('Napomena');

    await trigger.press('Enter');
    await confirm.press('Enter');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveText('Zaliha se koristi.');
    await expect(trigger).toBeFocused();

    await page.keyboard.press('Enter');
    await confirm.press('Enter');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await note.focus();
    await expect(page.getByRole('alert')).toHaveText('Zaliha se koristi.');
    await expect(trigger).toBeEnabled();
    await expect(note).toBeFocused();
});

test('leaving a changed form asks first, an untouched one does not', async ({
    mount,
    page,
}) => {
    await page.route('**/admin/inventory', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Zalihe' }),
    );
    await mount(<UnsavedChangesGuardHarness />);
    const location = page.url();
    const prompts: string[] = [];
    page.on('dialog', async (dialog) => {
        prompts.push(dialog.message());
        await dialog.dismiss();
    });
    const name = page.getByLabel('Naziv');
    const leave = page.getByRole('link', { name: 'Odustani' });

    await name.fill('Sjemenke');
    await page.getByRole('link', { name: 'Na dno' }).click();
    expect(prompts).toEqual([]);
    await leave.click();
    expect(prompts).toEqual([
        'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
    ]);
    expect(page.url()).toBe(`${location}#dno`);
    await expect(name).toHaveValue('Sjemenke');

    await name.fill('Sjeme');
    await leave.click();
    await expect(page.getByText('Zalihe')).toBeVisible();
    expect(prompts).toHaveLength(1);
});

test('saved text no longer asks, text from a failed save still does', async ({
    mount,
    page,
}) => {
    await page.route('**/admin/inventory', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Zalihe' }),
    );
    const prompts: string[] = [];
    page.on('dialog', async (dialog) => {
        prompts.push(dialog.message());
        await dialog.dismiss();
    });
    const component = await mount(<UnsavedChangesGuardHarness fails />);
    // React empties uncontrolled fields after an action, so type again.
    await page.getByLabel('Naziv').fill('Sjemenke');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.locator('output')).toHaveText('neuspjelo');
    await page.getByLabel('Naziv').fill('Sjemenke');
    await page.getByRole('link', { name: 'Odustani' }).click();
    expect(prompts).toHaveLength(1);
    await component.unmount();

    await mount(<UnsavedChangesGuardHarness />);
    await page.getByLabel('Naziv').fill('Sjemenke');
    await page.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.locator('output')).toHaveText('spremljeno');
    await page.getByRole('link', { name: 'Odustani' }).click();
    await expect(page.getByText('Zalihe')).toBeVisible();
    expect(prompts).toHaveLength(1);
});

test.describe('a date and time field in Zagreb', () => {
    test.use({ timezoneId: 'Europe/Zagreb' });

    test('sends the exact moment for the typed time', async ({
        mount,
        page,
    }) => {
        await mount(<DateTimeFieldHarness />);
        const field = page.getByLabel('Početak');
        const sent = page.getByLabel('Poslano');

        await field.fill('2026-12-28T08:00');
        await expect(page.getByLabel('Promjena')).toHaveText(
            '2026-12-28T07:00:00.000Z',
        );
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(sent).toHaveText('2026-12-28T07:00:00.000Z');

        await field.fill('2027-07-01T08:00');
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(sent).toHaveText('2027-07-01T06:00:00.000Z');

        await field.fill('');
        await expect(page.getByLabel('Promjena')).toHaveText('prazno');
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(sent).toHaveText('prazno');
    });

    test('shows a saved moment on the local clock and keeps it unless edited', async ({
        mount,
        page,
    }) => {
        await mount(
            <DateTimeFieldHarness defaultValue="2026-12-28T07:00:42.123Z" />,
        );
        const field = page.getByLabel('Početak');
        const sent = page.getByLabel('Poslano');

        await expect(field).toHaveValue('2026-12-28T08:00');
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(sent).toHaveText('2026-12-28T07:00:42.123Z');

        await field.fill('2026-12-28T09:15');
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(sent).toHaveText('2026-12-28T08:15:00.000Z');

        await field.fill('2026-12-28T08:00');
        await page.getByRole('button', { name: 'Spremi' }).click();
        await expect(sent).toHaveText('2026-12-28T07:00:42.123Z');
    });
});
