import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { OperationCreateDialogsHarness } from '../playwright/OperationCreateDialogsHarness';

test.use({ timezoneId: 'Europe/Zagreb' });

const dialogs = [
    { place: 'a raised bed', trigger: 'Nova operacija' },
    { place: 'the task list', trigger: 'Dodaj radnju' },
];

/** Holds every answer until `answer` is called, like a slow connection. */
async function holdCreates(page: Page, result: unknown) {
    const requests: Record<string, string>[] = [];
    let answer = () => {};
    const answered = new Promise<void>((resolve) => {
        answer = resolve;
    });
    await page.route('**/create-operation-test-action', async (route) => {
        requests.push(Object.fromEntries(route.request().postDataJSON()));
        await answered;
        await route.fulfill({ json: result });
    });
    return { requests, answer };
}

for (const { place, trigger } of dialogs) {
    test(`a double click and Enter create one task on ${place}`, async ({
        mount,
        page,
    }) => {
        const { requests, answer } = await holdCreates(page, {
            success: false,
            message: 'Odgovor je stigao.',
        });
        await mount(<OperationCreateDialogsHarness />);
        await page.getByRole('button', { name: trigger }).click();
        const dialog = page.getByRole('dialog');
        const planned = dialog.getByLabel('Planirani datum (opcionalno)');
        await planned.fill('2026-12-28T08:00');

        await dialog.getByRole('button', { name: 'Kreiraj' }).dblclick();
        await planned.press('Enter');
        answer();
        await expect(dialog.getByRole('alert')).toHaveText(
            'Odgovor je stigao.',
        );
        expect(requests).toHaveLength(1);
        expect(requests[0].scheduledDate).toBe('2026-12-28T07:00:00.000Z');
    });

    test(`"Kreiraj" shows progress and waits on ${place}`, async ({
        mount,
        page,
    }) => {
        const { answer } = await holdCreates(page, { success: true });
        await mount(<OperationCreateDialogsHarness />);
        await page.getByRole('button', { name: trigger }).click();
        const dialog = page.getByRole('dialog');

        await dialog.getByRole('button', { name: 'Kreiraj' }).click();
        const waiting = dialog.getByRole('button', { name: 'Kreiranje…' });
        await expect(waiting).toBeDisabled();
        answer();
        await expect(waiting).toHaveCount(0);
    });

    test(`a refused time is explained in the dialog on ${place}`, async ({
        mount,
        page,
    }) => {
        const message =
            'Planirani datum: vrijeme nije ispravno. Osvježi stranicu i pokušaj ponovno.';
        const { answer } = await holdCreates(page, { success: false, message });
        answer();
        await mount(<OperationCreateDialogsHarness />);
        await page.getByRole('button', { name: trigger }).click();
        const dialog = page.getByRole('dialog');

        await dialog.getByRole('button', { name: 'Kreiraj' }).click();
        await expect(dialog.getByRole('alert')).toHaveText(message);
        await expect(
            dialog.getByRole('button', { name: 'Kreiraj' }),
        ).toBeEnabled();
    });
}

test('the dialog of the task list closes after every created task', async ({
    mount,
    page,
}) => {
    const { requests, answer } = await holdCreates(page, { success: true });
    answer();
    await mount(<OperationCreateDialogsHarness />);
    const dialog = page.getByRole('dialog');

    for (const created of [1, 2]) {
        await page.getByRole('button', { name: 'Dodaj radnju' }).click();
        await dialog.getByRole('button', { name: 'Kreiraj' }).click();
        await expect(dialog).toHaveCount(0);
        expect(requests).toHaveLength(created);
    }
});

test('the creation time of a raised-bed task is an exact moment too', async ({
    mount,
    page,
}) => {
    const { requests, answer } = await holdCreates(page, { success: true });
    answer();
    await mount(<OperationCreateDialogsHarness />);
    await page.getByRole('button', { name: 'Nova operacija' }).click();
    const dialog = page.getByRole('dialog');
    await dialog
        .getByLabel('Datum kreiranja (opcionalno)')
        .fill('2026-12-26T22:30');

    await dialog.getByRole('button', { name: 'Kreiraj' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
        'Radnja je uspješno kreirana.',
    );
    expect(requests[0].timestamp).toBe('2026-12-26T21:30:00.000Z');
    expect(requests[0].scheduledDate).toBe('');
});
