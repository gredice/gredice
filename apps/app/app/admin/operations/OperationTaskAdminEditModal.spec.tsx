import { expect, test } from '@playwright/experimental-ct-react';
import { OperationTaskAdminEditHarness } from '../../../playwright/OperationTaskAdminEditHarness';

test.use({ timezoneId: 'Europe/Zagreb' });

for (const status of [
    'new',
    'planned',
    'pendingVerification',
    'completed',
    'blocked',
    'failed',
    'canceled',
] as const) {
    test(`editing is available for ${status} tasks`, async ({
        mount,
        page,
    }) => {
        await mount(<OperationTaskAdminEditHarness status={status} />);
        const trigger = page.getByRole('button', {
            name: 'Uredi zadatak radnje',
        });
        await expect(trigger).toHaveText('');
        await trigger.click();
        await expect(page.getByLabel('Datum radnje')).toBeEditable();
        await expect(
            page.getByRole('switch', { name: 'Potvrđena radnja' }),
        ).toBeEnabled();
        await expect(
            page.getByRole('checkbox', { name: 'Ivan' }),
        ).toBeEnabled();
    });
}

for (const { status, offered } of [
    { status: 'planned', offered: false },
    { status: 'completed', offered: false },
    { status: 'canceled', offered: true },
] as const) {
    test(`"Otkazano" is ${offered ? 'kept' : 'not offered'} for ${status} tasks`, async ({
        mount,
        page,
    }) => {
        await mount(<OperationTaskAdminEditHarness status={status} />);
        await page
            .getByRole('button', { name: 'Uredi zadatak radnje' })
            .click();
        await page.getByRole('combobox', { name: 'Status' }).click();
        await expect(
            page.getByRole('option', { name: 'Blokirano' }),
        ).toBeVisible();
        await expect(
            page.getByRole('option', { name: 'Otkazano' }),
        ).toHaveCount(offered ? 1 : 0);
    });
}

for (const { task, status, hasCustomer, shown } of [
    {
        task: 'a cancelled task of a customer',
        status: 'canceled',
        hasCustomer: true,
        shown: true,
    },
    {
        task: 'a cancelled task of the farm itself',
        status: 'canceled',
        hasCustomer: false,
        shown: false,
    },
    {
        task: 'a blocked task of a customer',
        status: 'blocked',
        hasCustomer: true,
        shown: false,
    },
] as const) {
    test(`reopening ${task} ${shown ? 'says that an earlier refund stays' : 'names no refund'}`, async ({
        mount,
        page,
    }) => {
        await mount(
            <OperationTaskAdminEditHarness
                status={status}
                hasCustomer={hasCustomer}
            />,
        );
        await page
            .getByRole('button', { name: 'Uredi zadatak radnje' })
            .click();
        const statusSelect = page.getByRole('combobox', { name: 'Status' });
        await expect(statusSelect).toBeVisible();
        const refundNote = page.getByText(
            'Ako su suncokreti za ovu radnju već vraćeni, ostaju kupcu i ne vraćaju se ponovno.',
        );
        await expect(refundNote).toHaveCount(0);

        await statusSelect.click();
        await page.getByRole('option', { name: 'Planirano' }).click();
        await expect(statusSelect).toHaveText('Planirano');
        await expect(refundNote).toHaveCount(shown ? 1 : 0);
    });
}

test('saves approval, assignees, dates, and preserved precision for a verified task', async ({
    mount,
    page,
}) => {
    await mount(<OperationTaskAdminEditHarness />);
    await page.getByRole('button', { name: 'Uredi zadatak radnje' }).click();
    await page.getByRole('switch', { name: 'Potvrđena radnja' }).click();
    await page.getByRole('checkbox', { name: 'Vesna' }).uncheck();
    await page.getByRole('checkbox', { name: 'Ivan' }).check();
    await page.getByLabel('Datum završetka').fill('2026-10-02T08:30');
    await page.getByLabel('Napomena korisnika').fill('Ujutro');
    await page.getByRole('button', { name: 'Spremi izmjene' }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    const saved = await page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.savedAdminTask ?? 'null'),
    );
    expect(saved[0]).toBe(5479);
    expect(saved[1]).toBe(42);
    expect(saved[2]).toMatchObject({
        status: 'completed',
        isAccepted: false,
        assignedUserIds: ['ivan'],
        timestamp: '2026-09-29T08:15:30.123Z',
        requestNote: 'Ujutro',
    });
    expect(saved[2].completedAt).toBe('2026-10-02T06:30:00.000Z');
});

for (const { typed, saved } of [
    { typed: '2026-12-31T00:00', saved: '2026-12-31T00:00:00.000Z' },
    { typed: '2026-12-31T01:00', saved: '2026-12-31T00:00:00.000Z' },
    { typed: '2026-07-01T00:00', saved: '2026-07-01T00:00:00.000Z' },
    { typed: '2026-07-01T08:30', saved: '2026-07-01T06:30:00.000Z' },
]) {
    test(`a task planned for ${typed} is saved for that day`, async ({
        mount,
        page,
    }) => {
        await mount(
            <OperationTaskAdminEditHarness scheduledDate="2026-12-29T00:00:00.000Z" />,
        );
        await page
            .getByRole('button', { name: 'Uredi zadatak radnje' })
            .click();
        const planned = page.getByLabel('Zakazano za');
        await expect(planned).toHaveValue('2026-12-29T00:00');

        await planned.fill(typed);
        await expect(planned).toHaveValue(typed);
        // The dates of a status still replace what was typed before.
        await page.getByLabel('Datum blokade').fill('2026-12-30T10:00');
        await page.getByRole('combobox', { name: 'Status' }).click();
        await page.getByRole('option', { name: 'Planirano' }).click();
        await expect(page.getByLabel('Datum blokade')).toHaveValue('');
        await expect(planned).toHaveValue(typed);

        await page.getByRole('button', { name: 'Spremi izmjene' }).click();
        await expect(page.getByRole('dialog')).not.toBeVisible();
        expect(
            await page.evaluate(
                () =>
                    JSON.parse(
                        document.documentElement.dataset.savedAdminTask ??
                            'null',
                    )[2],
            ),
        ).toMatchObject({ scheduledDate: saved, blockedAt: null });
    });
}

test('a concurrent edit preserves the draft and locks save until the editor is reopened', async ({
    mount,
    page,
}) => {
    await mount(<OperationTaskAdminEditHarness />);
    await page.getByRole('button', { name: 'Uredi zadatak radnje' }).click();
    await page.getByLabel('Napomena korisnika').fill('Sačuvaj unos');
    await page.evaluate(() => {
        document.documentElement.dataset.adminTaskConflict = 'true';
    });
    await page.getByRole('button', { name: 'Spremi izmjene' }).click();
    await expect(page.getByRole('alert')).toContainText('u međuvremenu');
    await expect(page.getByLabel('Napomena korisnika')).toHaveValue(
        'Sačuvaj unos',
    );
    await expect(
        page.getByRole('button', { name: 'Spremi izmjene' }),
    ).toBeDisabled();
});

test('a save failure preserves inputs and allows retry', async ({
    mount,
    page,
}) => {
    await mount(<OperationTaskAdminEditHarness />);
    await page.getByRole('button', { name: 'Uredi zadatak radnje' }).click();
    await page.getByLabel('Napomena korisnika').fill('Nacrt');
    await page.evaluate(() => {
        document.documentElement.dataset.adminTaskFailure = 'true';
    });
    await page.getByRole('button', { name: 'Spremi izmjene' }).click();
    await expect(page.getByRole('alert')).toContainText('Pokušaj ponovno');
    await expect(page.getByLabel('Napomena korisnika')).toHaveValue('Nacrt');
    await expect(
        page.getByRole('button', { name: 'Spremi izmjene' }),
    ).toBeEnabled();
});

for (const width of [390, 768, 1440]) {
    test(`task editor fits a ${width}px viewport`, async ({ mount, page }) => {
        await page.setViewportSize({ width, height: 1000 });
        await mount(<OperationTaskAdminEditHarness />);
        await page
            .getByRole('button', { name: 'Uredi zadatak radnje' })
            .click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        const box = await dialog.boundingBox();
        expect(box?.width).toBeLessThanOrEqual(width);
        expect(
            await dialog.evaluate(
                (element) => element.scrollWidth <= element.clientWidth,
            ),
        ).toBe(true);
        await page
            .getByRole('button', { name: 'Spremi izmjene' })
            .scrollIntoViewIfNeeded();
        await expect(
            page.getByRole('button', { name: 'Spremi izmjene' }),
        ).toBeInViewport();
        await page.screenshot({
            path: `/tmp/gredice-operation-editor-${width}.png`,
            fullPage: true,
        });
    });
}
