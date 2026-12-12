import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import type { BulkScheduleRequest } from '../app/admin/schedule/bulkScheduleActionModel';
import { BulkAssignRaisedBedHarness } from '../playwright/BulkAssignRaisedBedHarness';

// Matches the event the harness listens to for replacing its targets.
const bulkAssignTargetsEvent = 'bulk-assign-harness:operations';

const aleks = {
    id: 'aleks',
    userName: 'aleks@example.com',
    displayName: 'Aleks',
    avatarUrl: null,
};
const vesna = {
    id: 'vesna',
    userName: 'vesna@example.com',
    displayName: 'Vesna',
    avatarUrl: null,
};

function operation(id: number, assignmentRequired = false) {
    return {
        id,
        entityId: 10,
        taskVersionEventId: 20,
        farmUsers: [aleks, vesna],
        assignmentRequired,
    };
}

async function mockAssignments(page: Page) {
    const requests: BulkScheduleRequest[] = [];
    await page.route('**/bulk-schedule-test-action', async (route) => {
        const request: BulkScheduleRequest = route.request().postDataJSON();
        requests.push(request);
        await route.fulfill({
            json: request.targets.map(({ kind, id }) => ({
                key: `${kind}:${id}`,
                success: true,
            })),
        });
    });
    return requests;
}

test('blocks saving when a selected user stops being eligible', async ({
    mount,
    page,
}) => {
    const requests = await mockAssignments(page);
    const component = await mount(
        <BulkAssignRaisedBedHarness
            initialOperations={[operation(1), operation(2)]}
        />,
    );

    await component
        .getByRole('button', { name: 'Dodijeli korisnika svim zadacima' })
        .click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('label', { hasText: 'Vesna' }).click();
    const save = dialog.getByRole('button', { name: 'Spremi dodjelu' });
    await expect(save).toBeEnabled();

    await page.evaluate(
        ({ eventName, operations }) =>
            window.dispatchEvent(
                new CustomEvent(eventName, { detail: operations }),
            ),
        {
            eventName: bulkAssignTargetsEvent,
            operations: [operation(1), { ...operation(2), farmUsers: [aleks] }],
        },
    );

    await expect(
        dialog.getByText('Neki odabrani korisnici više nisu dostupni'),
    ).toBeVisible();
    await expect(
        dialog.getByText('Više nije dostupan za sve zadatke. Ukloni odabir.'),
    ).toBeVisible();
    await expect(save).toBeDisabled();

    // Unchecking removes the unavailable row.
    await dialog.locator('label', { hasText: 'Vesna' }).click();
    await expect(dialog.getByRole('checkbox', { name: /Vesna/ })).toHaveCount(
        0,
    );
    await dialog.locator('label', { hasText: 'Aleks' }).click();
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toBeHidden();
    expect(requests).toEqual([
        {
            type: 'assign',
            assignedUserIds: ['aleks'],
            targets: [1, 2].map((id) => ({
                kind: 'operation',
                id,
                entityId: 10,
                taskVersionEventId: 20,
            })),
        },
    ]);
});

test('requires a user when the group includes confirmed tasks', async ({
    mount,
    page,
}) => {
    const requests = await mockAssignments(page);
    const component = await mount(
        <BulkAssignRaisedBedHarness
            initialOperations={[operation(1), operation(2, true)]}
        />,
    );

    await component
        .getByRole('button', { name: 'Dodijeli korisnika svim zadacima' })
        .click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByText(
            'Potvrđeni zadaci (1) moraju ostati dodijeljeni, pa odaberi barem jednog korisnika.',
            { exact: false },
        ),
    ).toBeVisible();
    const save = dialog.getByRole('button', { name: 'Spremi dodjelu' });
    await expect(save).toBeDisabled();

    await dialog.locator('label', { hasText: 'Aleks' }).click();
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toBeHidden();
    expect(requests).toEqual([
        {
            type: 'assign',
            assignedUserIds: ['aleks'],
            targets: [1, 2].map((id) => ({
                kind: 'operation',
                id,
                entityId: 10,
                taskVersionEventId: 20,
            })),
        },
    ]);
});

test('allows clearing all assignments when no task is confirmed', async ({
    mount,
    page,
}) => {
    const requests = await mockAssignments(page);
    const component = await mount(
        <BulkAssignRaisedBedHarness
            initialOperations={[operation(1), operation(2)]}
        />,
    );

    await component
        .getByRole('button', { name: 'Dodijeli korisnika svim zadacima' })
        .click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByText('Bez odabira se uklanjaju sve dodjele.', {
            exact: false,
        }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Spremi dodjelu' }).click();
    await expect(dialog).toBeHidden();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ type: 'assign', assignedUserIds: [] });
});

test('reports partial assignment failure in the open dialog', async ({
    mount,
    page,
}) => {
    let requests = 0;
    await page.route('**/bulk-schedule-test-action', async (route) => {
        requests += 1;
        await route.fulfill({
            json: [
                { key: 'operation:1', success: true },
                {
                    key: 'operation:2',
                    success: false,
                    message: 'Jedan od korisnika nije dostupan za ovu radnju.',
                },
            ],
        });
    });
    const component = await mount(
        <BulkAssignRaisedBedHarness
            initialOperations={[operation(1), operation(2)]}
        />,
    );
    await component
        .getByRole('button', { name: 'Dodijeli korisnika svim zadacima' })
        .click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('label', { hasText: 'Aleks' }).click();
    await dialog.getByRole('button', { name: 'Spremi dodjelu' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
        'Skupna promjena nije uspjela za 1 od 2 zadataka. Jedan od korisnika nije dostupan za ovu radnju.',
    );
    expect(requests).toBe(1);
});

for (const width of [390, 1280]) {
    test(`distinguishes group actions from individual tasks at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 800 });
        const requests = await mockAssignments(page);
        await mount(
            <BulkAssignRaisedBedHarness
                grouped
                initialOperations={[operation(1), operation(2)]}
            />,
        );
        await page.getByRole('button', { name: 'Sažmi · Gredica 7' }).click();
        await expect(page.getByText('Zalijevanje')).toBeHidden();
        await page.getByRole('button', { name: 'Proširi · Gredica 7' }).click();
        await expect(page.getByText('Zalijevanje')).toBeVisible();
        const assign = page.getByRole('button', {
            name: 'Dodijeli korisnika svim zadacima (2)',
        });
        await expect(assign).toBeHidden();
        await page
            .getByRole('button', { name: 'Grupne radnje · Gredica 7' })
            .click();
        await expect(assign).toHaveText(/Dodijeli\s*\(2\)/);
        await assign.click();
        const dialog = page.getByRole('dialog', {
            name: 'Skupna dodjela korisnika',
        });
        await expect(dialog).toContainText('sve zadatke (2) za gredicu 7');
        await dialog.locator('label', { hasText: 'Vesna' }).click();
        await dialog.getByRole('button', { name: 'Spremi dodjelu' }).click();
        await expect(dialog).toBeHidden();
        await expect(assign).toBeHidden();
        expect(requests[0].targets).toHaveLength(2);
    });
}
