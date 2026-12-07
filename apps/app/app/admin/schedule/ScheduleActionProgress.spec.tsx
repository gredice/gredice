import { expect, test } from '@playwright/experimental-ct-react';
import { ScheduleActionQueueHarness } from '../../../playwright/ScheduleActionQueueHarness';

test('shows queued and running changes and hands off the final version after a multi-event completion', async ({
    mount,
    page,
}) => {
    const started: { id: number; status: string; expectedVersion: number }[] =
        [];
    const first = Promise.withResolvers<void>();
    await page.route('**/schedule-test-action', async (route) => {
        const body = route.request().postDataJSON();
        started.push(body);
        if (body.id === 1 && body.status === 'completed') await first.promise;
        await route.fulfill({
            json: {
                success: true,
                taskVersionEventId: body.expectedVersion + 2,
            },
        });
    });
    const component = await mount(<ScheduleActionQueueHarness />);
    await component.getByRole('button', { name: '1: completed' }).click();
    await expect(page.getByRole('status')).toHaveText('Obrada promjena: 1');
    await component.getByRole('button', { name: '1: canceled' }).click();
    await expect(page.getByRole('status')).toHaveText('Obrada promjena: 2');
    await component.getByRole('button', { name: '2: completed' }).click();
    await expect.poll(() => started.map(({ id }) => id)).toEqual([1, 2]);
    await expect(page.getByRole('status')).toHaveText('Obrada promjena: 2');
    await expect(component.getByTestId('value-1')).toHaveText('canceled');
    first.resolve();
    await expect.poll(() => started.length).toBe(3);
    expect(started[2]).toEqual({
        id: 1,
        status: 'canceled',
        expectedVersion: 12,
    });
    await expect(page.getByRole('status')).toHaveText(
        'Sve promjene rasporeda su obrađene.',
    );
});

test('restores a failed change and clears progress so the task can be retried', async ({
    mount,
    page,
}) => {
    const first = Promise.withResolvers<void>();
    let failed = false;
    await page.route('**/schedule-test-action', async (route) => {
        await first.promise;
        await route.fulfill({
            json: failed
                ? { success: true }
                : { success: false, message: 'Pokušajte ponovno.' },
        });
        failed = true;
    });
    const component = await mount(<ScheduleActionQueueHarness />);
    await component.getByRole('button', { name: '1: completed' }).click();
    await expect(component.getByTestId('value-1')).toHaveText('completed');
    await expect(page.getByRole('status')).toHaveText('Obrada promjena: 1');
    first.resolve();
    await expect(component.getByTestId('value-1')).toHaveText('planned');
    await expect(page.getByRole('status')).toHaveText(
        'Sve promjene rasporeda su obrađene.',
    );
    await component.getByRole('button', { name: '1: completed' }).click();
    await expect(component.getByTestId('value-1')).toHaveText('completed');
    await expect(page.getByRole('status')).toHaveText(
        'Sve promjene rasporeda su obrađene.',
    );
});

test('one bulk request restores only failed rows and hands off successful versions', async ({
    mount,
    page,
}) => {
    const slow = Promise.withResolvers<void>();
    const started: { id: number; status: string; expectedVersion: number }[] =
        [];
    const batches: unknown[] = [];
    await page.route('**/bulk-schedule-test-action', async (route) => {
        batches.push(route.request().postDataJSON());
        await slow.promise;
        await route.fulfill({
            json: [
                {
                    key: 'operation:1',
                    success: false,
                    message: 'Task changed.',
                },
                {
                    key: 'operation:2',
                    success: true,
                    scheduleTaskVersions: [
                        { key: 'operation:2', previous: 10, current: 14 },
                    ],
                },
            ],
        });
    });
    await page.route('**/schedule-test-action', async (route) => {
        const body = route.request().postDataJSON();
        started.push(body);
        await route.fulfill({
            json: { success: true, taskVersionEventId: 15 },
        });
    });
    const component = await mount(<ScheduleActionQueueHarness />);
    await component.getByRole('button', { name: 'Cancel both' }).click();
    await expect.poll(() => batches.length).toBe(1);
    expect(batches).toEqual([
        {
            type: 'cancel',
            reason: 'Zatvaranje',
            shouldRefund: true,
            shouldNotify: false,
            targets: [1, 2].map((id) => ({
                kind: 'operation',
                id,
                entityId: 55,
                taskVersionEventId: 10,
            })),
        },
    ]);
    await expect(component.getByTestId('value-1')).toHaveText('canceled');
    await expect(component.getByTestId('value-2')).toHaveText('canceled');
    await expect(page.getByRole('status')).toHaveText('Obrada promjena: 1');
    slow.resolve();
    await expect(component.getByTestId('value-1')).toHaveText('planned');
    await expect(component.getByTestId('value-2')).toHaveText('canceled');
    await component.getByRole('button', { name: '2: completed' }).click();
    await expect
        .poll(() => started)
        .toEqual([{ id: 2, status: 'completed', expectedVersion: 14 }]);
    expect(batches).toHaveLength(1);
    await expect(page.getByRole('status')).toHaveText(
        'Sve promjene rasporeda su obrađene.',
    );
});
