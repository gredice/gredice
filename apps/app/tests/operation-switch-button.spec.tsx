import { expect, test } from '@playwright/experimental-ct-react';
import { OperationSwitchButton } from '../components/operations/OperationSwitchButton';

test('a double click changes the task once and shows progress', async ({
    mount,
    page,
}) => {
    const sent: unknown[] = [];
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route('**/task-test-action/switch', async (route) => {
        sent.push(route.request().postDataJSON()[1]);
        await promise;
        await route.fulfill({ json: { success: true } });
    });
    await mount(
        <OperationSwitchButton
            operationId={1}
            currentEntityId={5}
            taskVersionEventId={100}
            operationStatus="planned"
            operationLabel="Zalijevanje"
            operationOptions={[
                { id: 5, label: 'Zalijevanje' },
                { id: 6, label: 'Plijevljenje' },
            ]}
        />,
    );

    await page.getByRole('button', { name: 'Promijeni radnju' }).click();
    const dialog = page.getByRole('dialog', { name: 'Promijeni radnju' });
    const save = dialog.locator('button[type="submit"]');
    await expect(save).toBeDisabled();
    await dialog.getByRole('combobox', { name: 'Nova radnja' }).click();
    await page.getByRole('option', { name: 'Plijevljenje' }).click();

    await save.dblclick();
    await page.keyboard.press('Enter');
    await expect(save).toBeDisabled();
    await expect(save).toContainText('Spremanje…');
    resolve();
    await expect(dialog).toHaveCount(0);
    expect(sent).toEqual([
        {
            operationId: '1',
            expectedEntityId: '5',
            expectedTaskVersionEventId: '100',
            entityId: '6',
        },
    ]);
});
