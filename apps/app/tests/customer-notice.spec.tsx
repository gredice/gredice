import { expect, test } from '@playwright/experimental-ct-react';
import { ApprovalTaskRow } from '../app/admin/approvals/ApprovalTaskRow';
import type { OperationsListStatus } from '../app/admin/operations/operationsListTypes';
import { BulkCancelRaisedBedButton } from '../app/admin/schedule/BulkCancelRaisedBedButton';
import { BulkPhotoOperationImportModal } from '../app/admin/schedule/BulkPhotoOperationImportModal';
import { CompletePlantingModal } from '../app/admin/schedule/CompletePlantingModal';
import { OptimisticScheduleActionsProvider } from '../app/admin/schedule/useOptimisticScheduleActions';
import { OperationListItem } from '../components/operations/OperationListItem';
import { RaisedBedOperationsHarness } from '../playwright/RaisedBedOperationsHarness';
import { ScheduleDayHarness } from '../playwright/ScheduleDayHarness';
import { ScheduleTasksHarness } from '../playwright/ScheduleTasksHarness';

const notice = 'Kupac će dobiti obavijest.';

for (const { place, group, notices } of [
    { place: 'a raised bed', group: 'bed-50', notices: 1 },
    { place: 'a farm', group: 'farm-3', notices: 0 },
]) {
    test(`Raspored says who hears about a finished task of ${place}`, async ({
        mount,
        page,
    }) => {
        await mount(<ScheduleTasksHarness />);
        const tasks = page.locator(`[id="2026-12-28-${group}"]`);
        const dialog = page.getByRole('dialog');

        await tasks.getByRole('button', { name: 'Potvrdi' }).click();
        await expect(dialog).toContainText('Plijevljenje');
        await expect(dialog.getByText(notice)).toHaveCount(notices);
        await dialog.getByRole('button', { name: 'Odustani' }).click();
        await expect(dialog).toHaveCount(0);

        await tasks.getByRole('button', { name: 'Završi' }).click();
        await expect(dialog).toContainText('Okopavanje');
        await expect(dialog.getByText(notice)).toHaveCount(notices);
    });
}

/** A task as the list on /admin/operations shows it. */
function listedTask(status: OperationsListStatus, accountId: string | null) {
    return (
        <OperationListItem
            list={{}}
            operation={{
                kind: 'operation',
                rowId: 'operation:12',
                id: 12,
                accountId,
                entityId: 7,
                entityTypeName: 'operation',
                taskVersionEventId: 40,
                label: 'Zalijevanje',
                operationDefinition: {},
                status,
                accountUserNames: [],
                assignedUserNames: [],
                farmName: null,
                gardenName: null,
                raisedBedPhysicalId: null,
                raisedBedName: null,
                raisedBedFieldPosition: null,
                timestamp: '2026-12-20T10:00:00.000Z',
                createdAt: null,
                scheduledDate: null,
                completedAt: null,
                completionNotes: null,
            }}
        />
    );
}

for (const { place, accountId, notices, choices } of [
    {
        place: 'a customer',
        accountId: 'account-test',
        notices: 1,
        choices: [
            'Vrati suncokrete Vraćaju se najviše jednom po radnji.',
            'Pošalji korisniku i farmi (Slack)',
        ],
    },
    {
        place: 'a farm',
        accountId: null,
        notices: 0,
        choices: ['Pošalji farmi (Slack)'],
    },
]) {
    test(`Radnje says who hears about a verified task of ${place}`, async ({
        mount,
        page,
    }) => {
        await mount(listedTask('pendingVerification', accountId));

        await page.getByTitle('Verificiraj operaciju').click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toContainText('Zalijevanje');
        await expect(dialog.getByText(notice)).toHaveCount(notices);
    });

    test(`Radnje offers for a cancelled task of ${place} only what there is`, async ({
        mount,
        page,
    }) => {
        await mount(listedTask('planned', accountId));

        await page.getByTitle('Otkaži operaciju').click();
        const boxes = page.getByRole('dialog').getByRole('checkbox');
        await expect(boxes).toHaveCount(choices.length);
        for (const [index, choice] of choices.entries()) {
            await expect(boxes.nth(index)).toHaveAccessibleName(choice);
        }
    });
}

test('the tasks of a raised bed say that verifying tells the customer', async ({
    mount,
    page,
}) => {
    await mount(<RaisedBedOperationsHarness />);
    await page.getByRole('button', { name: 'Učitaj još (26)' }).click();
    await page.getByRole('button', { name: 'Učitaj još (1)' }).click();
    await page.getByTitle('Verificiraj operaciju').click();
    await expect(page.getByRole('dialog').getByText(notice)).toBeVisible();
});

test('completing a sowing says that the customer is told', async ({
    mount,
    page,
}) => {
    await mount(
        <CompletePlantingModal label="Rajčica" onConfirm={async () => {}} />,
    );
    await page.getByRole('button', { name: 'Završi' }).click();
    await expect(page.getByRole('dialog').getByText(notice)).toBeVisible();
});

test('cancelling many sowings says that customers are refunded and told', async ({
    mount,
    page,
}) => {
    await mount(
        <OptimisticScheduleActionsProvider>
            <BulkCancelRaisedBedButton
                physicalId="dan"
                fields={[
                    {
                        id: 1,
                        expectedPlantCycleEventId: 20,
                        expectedPlantCycleVersionEventId: 25,
                        expectedPlantSortId: 50,
                        notifiesCustomer: true,
                    },
                ]}
                operations={[]}
            />
        </OptimisticScheduleActionsProvider>,
    );
    await page.getByRole('button', { name: 'Otkaži (1)' }).click();
    await expect(
        page
            .getByRole('dialog')
            .getByText(
                'kupac dobiva natrag plaćeni iznos u suncokretima, najviše jednom po sadnji, i obavijest',
            ),
    ).toBeVisible();
});

const sowingRefund =
    'kupac dobiva natrag plaćeni iznos u suncokretima, najviše jednom po sadnji, i obavijest s razlogom otkazivanja.';

for (const { what, group, menu, position = 0, says, choices = [] } of [
    {
        what: 'all sowings of a day with a bed without a customer',
        menu: 'Cijeli dan · 28. 12.',
        says: `Svi odabrani zadaci (2) bit će otkazani. Za sijanja u gredicama koje imaju kupca, ${sowingRefund}`,
    },
    {
        what: 'all tasks of a day with tasks that have no customer',
        menu: 'Cijeli dan · 28. 12.',
        position: 1,
        says: 'Svi odabrani zadaci (3) bit će otkazani.',
        choices: [
            'Vrati suncokrete za radnje koje imaju kupca',
            'Pošalji obavijest o radnjama korisnicima i farmi (Slack)',
        ],
    },
    {
        what: 'all sowings of a customer in a bed',
        group: 'sowing-50',
        menu: 'Grupne radnje · Gredica 1 · Sijanje',
        says: `Svi odabrani zadaci (1) bit će otkazani. Za sijanja ${sowingRefund}`,
    },
    {
        what: 'all sowings of a bed without a customer',
        group: 'sowing-51',
        menu: 'Grupne radnje · Gredica 2 · Sijanje',
        says: 'Svi odabrani zadaci (1) bit će otkazani.',
    },
    {
        what: 'all tasks of a customer in a bed',
        group: 'bed-50',
        menu: 'Grupne radnje · Gredica 1 · Radnje',
        says: 'Svi odabrani zadaci (1) bit će otkazani.',
        choices: [
            'Vrati suncokrete za radnje',
            'Pošalji obavijest o radnjama korisnicima i farmi (Slack)',
        ],
    },
    {
        what: 'all tasks of a bed without a customer',
        group: 'bed-51',
        menu: 'Grupne radnje · Gredica 2 · Radnje',
        says: 'Svi odabrani zadaci (1) bit će otkazani.',
        choices: ['Pošalji farmi (Slack)'],
    },
    {
        what: 'all tasks of the farm itself',
        group: 'farm-3',
        menu: 'Grupne radnje · Farma Test · Radnje',
        says: 'Svi odabrani zadaci (1) bit će otkazani.',
        choices: ['Pošalji farmi (Slack)'],
    },
    {
        what: 'a sowing of a customer',
        group: 'sowing-50',
        menu: 'Više · 1 - sijanje: 1 Rajčica',
        says: 'Kupac dobiva natrag plaćeni iznos u suncokretima, i kad je platio eurima. Vraća se najviše jednom po sadnji. Za biljku iz zalihe nema povrata. Kupac će dobiti obavijest s razlogom otkazivanja. To se ne može poništiti.',
    },
    {
        what: 'a sowing in a bed without a customer',
        group: 'sowing-51',
        menu: 'Više · 1 - sijanje: 1 Rajčica',
        says: 'Sijanje će biti otkazano. To se ne može poništiti.',
    },
    {
        what: 'a task of a customer',
        group: 'bed-50',
        menu: 'Više · Zalijevanje',
        says: 'Operacija će biti otkazana. Koristi opcije ispod za povrat suncokreta te slanje obavijesti korisniku i farmi u Slacku. Ako je operacija plaćena suncokretima, preporučujemo da ih vratiš.',
        choices: [
            'Vrati suncokrete Vraćaju se najviše jednom po radnji.',
            'Pošalji korisniku i farmi (Slack)',
        ],
    },
    {
        what: 'a task in a bed without a customer',
        group: 'bed-51',
        menu: 'Više · Zalijevanje',
        says: 'Operacija će biti otkazana.',
        choices: ['Pošalji farmi (Slack)'],
    },
    {
        what: 'a task of the farm itself',
        group: 'farm-3',
        menu: 'Više · Zalijevanje',
        says: 'Operacija će biti otkazana.',
        choices: ['Pošalji farmi (Slack)'],
    },
]) {
    test(`cancelling ${what} promises only what the customer gets`, async ({
        mount,
        page,
    }) => {
        await mount(<ScheduleDayHarness />);
        const place = group ? page.locator(`[id="2026-12-28-${group}"]`) : page;
        await place.getByRole('button', { name: menu }).click();
        await page
            .getByRole('dialog', { name: menu })
            .getByRole('button', { name: /^Otkaži/ })
            .nth(position)
            .click();

        const dialog = page.getByRole('dialog', { name: /^Otkaži: / });
        await expect(dialog.getByText(says, { exact: true })).toBeVisible();
        const checkboxes = dialog.getByRole('checkbox');
        await expect(checkboxes).toHaveCount(choices.length);
        for (const [index, name] of choices.entries()) {
            await expect(checkboxes.nth(index)).toHaveAccessibleName(name);
            await expect(checkboxes.nth(index)).toBeChecked();
        }
    });
}

test('a photo import says that customers are told once a bed of theirs is chosen', async ({
    mount,
    page,
}) => {
    const target = { expectedEntityId: 9, expectedTaskVersionEventId: 40 };
    await mount(
        <BulkPhotoOperationImportModal
            dateKey="2026-12-28"
            targets={[
                {
                    ...target,
                    operationId: 1,
                    physicalId: '1',
                    notifiesCustomer: false,
                },
                {
                    ...target,
                    operationId: 2,
                    physicalId: '2',
                    notifiesCustomer: true,
                },
            ]}
        />,
    );
    await page.getByRole('button', { name: 'Učitaj fotografije' }).click();
    const dialog = page.getByRole('dialog');
    const photos = dialog.locator('input[type="file"]').first();
    const photo = (name: string) => ({
        name,
        mimeType: 'image/png',
        buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            'base64',
        ),
    });

    await photos.setInputFiles(photo('Gr1.png'));
    await expect(
        dialog.getByRole('button', { name: 'Učitaj i završi 1 radnju' }),
    ).toBeEnabled();
    await expect(dialog.getByText('Kupci će dobiti obavijest.')).toHaveCount(0);

    await photos.setInputFiles(photo('Gr2.png'));
    await expect(
        dialog.getByRole('button', { name: 'Učitaj i završi 2 radnje' }),
    ).toBeEnabled();
    await expect(dialog.getByText('Kupci će dobiti obavijest.')).toBeVisible();
});

test('an approval says what the customer gets, a refusal tells nobody', async ({
    mount,
}) => {
    const row = await mount(
        <ul>
            <ApprovalTaskRow
                task={{
                    id: 'approval:tomato',
                    kind: 'plantStatusRequest',
                    requestId: 'tomato',
                    title: 'Promjena stanja biljke',
                    description: 'Polje 1: Rajčica',
                    receivedAt: new Date('2026-12-20T10:00:00Z'),
                    accountId: 'account-test',
                    currentStatus: 'sowed',
                    requestedStatus: 'notSprouted',
                    requestedBy: 'Vrtlar',
                }}
                showRaisedBedLink={false}
                onApprove={() => {}}
                onReject={() => {}}
            />
        </ul>,
    );

    const approve = row.getByRole('button', { name: 'Odobri' });
    await expect(approve).toHaveAccessibleDescription(
        /plaćeni iznos.*farmeru se oduzima 50 %.*Kupac će dobiti obavijest\./,
    );
    await expect(
        row.getByText('kupac dobiva natrag plaćeni iznos'),
    ).toBeVisible();
    await expect(
        row.getByRole('button', { name: 'Odbij' }),
    ).toHaveAccessibleDescription('Odbij');
});
