import { expect, test } from '@playwright/experimental-ct-react';
import { OperationCancelButton } from '../components/operations/OperationCancelButton';
import { OperationPageHarness } from '../playwright/OperationPageHarness';

function task(status: string) {
    return { id: 12, entityId: 7, taskVersionEventId: 40, status };
}

for (const status of ['new', 'planned', 'failed', 'blocked']) {
    test(`cancelling a ${status} task offers a refund and a notice`, async ({
        mount,
        page,
    }) => {
        await mount(
            <OperationCancelButton
                operation={task(status)}
                operationLabel="Zalijevanje"
            />,
        );

        await page.getByRole('button', { name: 'Otkaži operaciju' }).click();
        const dialog = page.getByRole('dialog', {
            name: 'Otkaži: Zalijevanje',
        });
        await expect(
            dialog.getByRole('checkbox', { name: 'Vrati suncokrete' }),
        ).toBeChecked();
        await expect(
            dialog.getByRole('checkbox', {
                name: 'Pošalji korisniku i farmi (Slack)',
            }),
        ).toBeChecked();
    });
}

for (const status of ['pendingVerification', 'completed', 'canceled']) {
    test(`a ${status} task has no cancel button`, async ({ mount, page }) => {
        await mount(
            <div>
                Radnja
                <OperationCancelButton
                    operation={task(status)}
                    operationLabel="Zalijevanje"
                />
            </div>,
        );

        await expect(page.getByText('Radnja')).toBeVisible();
        await expect(page.getByRole('button')).toHaveCount(0);
    });
}

for (const { owner, taskId, says, choices } of [
    {
        owner: 'a customer',
        taskId: 1,
        says: /Ako je operacija plaćena suncokretima/,
        choices: [
            'Vrati suncokrete Vraćaju se najviše jednom po radnji.',
            'Pošalji korisniku i farmi (Slack)',
        ],
    },
    {
        owner: 'the farm itself',
        taskId: 2,
        says: 'Operacija će biti otkazana.',
        choices: ['Pošalji farmi (Slack)'],
    },
]) {
    test(`the page of a planned task of ${owner} offers cancelling it`, async ({
        mount,
        page,
    }) => {
        await mount(<OperationPageHarness taskId={taskId} />);
        await page.getByRole('button', { name: 'Otkaži operaciju' }).click();

        const dialog = page.getByRole('dialog', {
            name: 'Otkaži: Zalijevanje',
        });
        await expect(dialog.getByText(says, { exact: true })).toBeVisible();
        const checkboxes = dialog.getByRole('checkbox');
        await expect(checkboxes).toHaveCount(choices.length);
        for (const [index, name] of choices.entries()) {
            await expect(checkboxes.nth(index)).toHaveAccessibleName(name);
            await expect(checkboxes.nth(index)).toBeChecked();
        }
    });
}

test('the page of a finished task does not offer cancelling it', async ({
    mount,
    page,
}) => {
    await mount(<OperationPageHarness taskId={3} />);

    await expect(
        page.getByRole('button', { name: 'Uredi zadatak radnje' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Otkaži operaciju' }),
    ).toHaveCount(0);
});

for (const { owner, taskId, notes } of [
    { owner: 'a customer', taskId: 4, notes: 1 },
    { owner: 'the farm itself', taskId: 5, notes: 0 },
]) {
    test(`the page of a cancelled task of ${owner} ${notes ? 'says' : 'does not say'} that an earlier refund stays`, async ({
        mount,
        page,
    }) => {
        await mount(<OperationPageHarness taskId={taskId} />);
        await page
            .getByRole('button', { name: 'Uredi zadatak radnje' })
            .click();
        const status = page.getByRole('combobox', { name: 'Status' });
        await status.click();
        await page.getByRole('option', { name: 'Planirano' }).click();

        await expect(status).toHaveText('Planirano');
        await expect(
            page.getByText('Ako su suncokreti za ovu radnju već vraćeni'),
        ).toHaveCount(notes);
    });
}
