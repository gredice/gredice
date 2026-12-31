import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { ScheduleTasksHarness } from '../playwright/ScheduleTasksHarness';

const dialogs = [
    {
        name: 'moving a task',
        menu: 'Više · Zalijevanje',
        trigger: 'Promijeni termin',
        // The row counts as planned at once, which renames the button.
        save: /Zakaži|Prerasporedi/,
        sent: ['reschedule'],
    },
    {
        name: 'moving all tasks of a raised bed',
        menu: 'Grupne radnje · Gredica B1 · Radnje',
        trigger: 'Zakaži (1)',
        save: 'Zakaži sve',
        sent: ['reschedule'],
    },
    {
        name: 'cancelling a task',
        menu: 'Više · Zalijevanje',
        trigger: 'Otkaži',
        reason: 'Kiša',
        save: 'Otkaži operaciju',
        sent: ['cancel'],
    },
];

/** Lists the actions the page sends and answers none before `answer`. */
async function holdActions(page: Page) {
    const sent: string[] = [];
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route('**/task-test-action/*', async (route) => {
        sent.push(new URL(route.request().url()).pathname.split('/')[2]);
        await promise;
        await route.fulfill({ json: { success: true } });
    });
    await page.route('**/bulk-schedule-test-action', async (route) => {
        const { type, targets } = route.request().postDataJSON();
        sent.push(type);
        await promise;
        await route.fulfill({
            json: targets.map(({ kind, id }: { kind: string; id: number }) => ({
                key: `${kind}:${id}`,
                success: true,
            })),
        });
    });
    return { sent, answer: resolve };
}

for (const { name, menu, trigger, reason, save, sent } of dialogs) {
    async function openDialog(page: Page) {
        const group = page.locator('[id="2026-12-28-bed-50"]');
        await group.getByRole('button', { name: menu }).click();
        await page.getByRole('button', { name: trigger, exact: true }).click();
        const dialog = page.getByRole('dialog').filter({ hasText: 'Odustani' });
        if (reason) {
            await dialog.getByPlaceholder('Unesite razlog').fill(reason);
        }
        return dialog;
    }

    test(`"Odustani" sends nothing when ${name}`, async ({ mount, page }) => {
        const actions = await holdActions(page);
        actions.answer();
        await mount(<ScheduleTasksHarness />);
        const dialog = await openDialog(page);

        await dialog.getByRole('button', { name: 'Odustani' }).click();
        await expect(dialog).toHaveCount(0);
        expect(actions.sent).toEqual([]);
        await expect(page.getByText('Otkazano')).toHaveCount(0);
    });

    test(`a double click sends once when ${name}`, async ({ mount, page }) => {
        const actions = await holdActions(page);
        await mount(<ScheduleTasksHarness />);
        const dialog = await openDialog(page);

        const saveButton = dialog.getByRole('button', { name: save });
        await saveButton.dblclick();
        await page.keyboard.press('Enter');
        await expect(saveButton).toBeDisabled();
        actions.answer();
        await expect(dialog).toHaveCount(0);
        expect(actions.sent).toEqual(sent);
    });
}
