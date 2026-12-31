import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { AccountReferralsForm } from '../app/admin/accounts/[accountId]/AccountReferralsForm';
import { AssignFarmUserForm } from '../app/admin/farms/[farmId]/AssignFarmUserForm';
import { FarmSlackChannelForm } from '../app/admin/farms/[farmId]/FarmSlackChannelForm';
import { FarmSnowAccumulationForm } from '../app/admin/farms/[farmId]/FarmSnowAccumulationForm';
import { AdventPhysicalGiftsCard } from '../app/admin/occasions/AdventPhysicalGiftsCard';
import { CreateSensorModal } from '../app/admin/sensors/CreateSensorModal';
import { PeoplePagesHarness } from '../playwright/PeoplePagesHarness';

const sent = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.sent ?? '[]'),
    );

/** Checks that a double click sends one thing and that the button waits. */
async function doubleClick(page: Page, name: string, pendingLabel: string) {
    const before = (await sent(page)).length;
    const button = page.getByRole('button', { name, exact: true });
    await button.dblclick();
    expect(await sent(page)).toHaveLength(before + 1);
    // The spinner adds its own label in front while the action runs.
    await expect(
        page.getByRole('button', { name: new RegExp(`${pendingLabel}$`) }),
    ).toBeDisabled();
    await expect(button).toBeEnabled();
}

test('a double click on "Dodjeli" credits the account once', async ({
    mount,
    page,
}) => {
    await mount(<PeoplePagesHarness part="sunflowers" />);

    await page.getByRole('button', { name: 'Dodjeli suncokrete' }).click();
    await page.getByLabel('Iznos').fill('100');
    await doubleClick(page, 'Dodjeli', 'Dodjeljivanje…');

    expect(await sent(page)).toEqual([['earn', 'racun-1', 100, 'gift']]);
});

test('a rejected achievement can be approved, once', async ({
    mount,
    page,
}) => {
    await mount(<PeoplePagesHarness part="achievements" />);
    const row = (status: string) =>
        page.getByRole('listitem').filter({ hasText: status });

    await expect(row('Na čekanju').getByRole('button')).toHaveText([
        'Odobri',
        'Odbij',
    ]);
    const approved = row('Radnja: —');
    await expect(approved).toHaveCount(1);
    await expect(approved.getByRole('button')).toHaveCount(0);

    const rejected = row('Odbijeno');
    await expect(rejected.getByRole('button')).toHaveText(['Odobri']);
    await rejected.getByRole('button').dblclick();
    await expect(
        rejected.getByRole('button', { name: /Odobravanje…$/ }),
    ).toBeDisabled();
    await expect(
        rejected.getByRole('button', { name: 'Odobri' }),
    ).toBeEnabled();
    expect(await sent(page)).toEqual([['approve', 2]]);

    await doubleClick(page, 'Odbij', 'Odbijanje…');
    expect(await sent(page)).toEqual([
        ['approve', 2],
        ['deny', 1],
    ]);
});

test('a double click on a community edit decision sends it once', async ({
    mount,
    page,
}) => {
    await mount(<PeoplePagesHarness part="communityEdit" />);

    await doubleClick(page, 'Odobri i primijeni', 'Spremanje…');
    await doubleClick(page, 'Odbij', 'Spremanje…');
    await doubleClick(page, 'Označi konflikt', 'Spremanje…');

    expect(await sent(page)).toEqual([
        ['approveEdit', 7],
        ['rejectEdit', 7],
        ['conflictEdit', 7],
    ]);
});

test('a double click opens the advent survey once', async ({ mount, page }) => {
    await mount(<AdventPhysicalGiftsCard gifts={[]} replies={[]} />);
    await doubleClick(page, 'Otvori anketu za preuzimanje', 'Otvaranje…');
    expect(await sent(page)).toEqual([['adventSurvey', {}]]);
});

test('a double click on "Kreiraj senzor" makes one sensor', async ({
    mount,
    page,
}) => {
    await mount(
        <CreateSensorModal raisedBeds={[{ id: 4, physicalId: '12' }]} />,
    );
    await page.getByRole('button', { name: 'Dodaj' }).click();
    await page.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Gr 12' }).click();
    await page.getByLabel('Signalco ID').fill('S-1');
    await doubleClick(page, 'Kreiraj senzor', 'Kreiranje…');
    expect(await sent(page)).toEqual([
        ['sensor', { raisedBedId: '4', sensorSignalcoId: 'S-1' }],
    ]);
});

test('each referral button sends its own form once and shows its own progress', async ({
    mount,
    page,
}) => {
    await mount(
        <AccountReferralsForm
            accountId="racun-1"
            currentCode="ANA"
            usedReferral={{ code: 'IVO', account: null }}
        />,
    );
    await doubleClick(page, 'Spremi kod', 'Spremanje…');
    await doubleClick(page, 'Očisti preporučitelja', 'Čišćenje…');
    expect(await sent(page)).toEqual([
        ['setCode', { accountId: 'racun-1', code: 'ANA' }],
        ['clearCode', { accountId: 'racun-1' }],
    ]);
});

const farmForms = [
    {
        name: 'Slack channel',
        form: <FarmSlackChannelForm farmId={3} slackChannelId="C1" />,
        change: (page: Page) => page.getByLabel('Slack kanal').fill('C2'),
        keepsChange: (page: Page) =>
            expect(page.getByLabel('Slack kanal')).toHaveValue('C2'),
        save: 'Spremi kanal',
        pendingLabel: 'Spremanje…',
    },
    {
        name: 'snow',
        form: <FarmSnowAccumulationForm farmId={3} snowAccumulation={0} />,
        change: (page: Page) => page.getByLabel('Snijeg (cm)').fill('5'),
        keepsChange: (page: Page) =>
            expect(page.getByLabel('Snijeg (cm)')).toHaveValue('5'),
        save: 'Spremi',
        pendingLabel: 'Spremanje…',
    },
    {
        name: 'user',
        form: (
            <AssignFarmUserForm
                farmId={3}
                users={[{ id: 'ana', label: 'Ana Primjer' }]}
                assignedUserIds={[]}
            />
        ),
        change: async (page: Page) => {
            await page.getByRole('combobox').click();
            await page.getByRole('option', { name: 'Ana Primjer' }).click();
        },
        keepsChange: (page: Page) =>
            expect(page.getByRole('combobox')).toHaveText('Ana Primjer'),
        save: 'Dodaj korisnika',
        pendingLabel: 'Dodavanje…',
    },
];

for (const farmForm of farmForms) {
    test(`leaving a changed farm ${farmForm.name} form asks first, a saved one does not`, async ({
        mount,
        page,
    }) => {
        await page.route('**/admin/inventory', (route) =>
            route.fulfill({
                contentType: 'text/html',
                body: 'Stranica zaliha',
            }),
        );
        await mount(
            <main>
                <a href="/admin/inventory">Zalihe</a>
                {farmForm.form}
            </main>,
        );
        const location = page.url();
        const questions: string[] = [];
        page.on('dialog', async (dialog) => {
            questions.push(dialog.message());
            await dialog.dismiss();
        });
        const leave = page.getByRole('link', { name: 'Zalihe' });

        await farmForm.change(page);
        await leave.click();
        expect(questions).toEqual([
            'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
        ]);
        expect(page.url()).toBe(location);
        await farmForm.keepsChange(page);

        await page.evaluate(() => {
            document.documentElement.dataset.refused = 'yes';
        });
        await doubleClick(page, farmForm.save, farmForm.pendingLabel);
        await expect(page.getByText('Nije spremljeno.')).toBeVisible();
        expect(await sent(page)).toHaveLength(1);
        await leave.click();
        expect(questions).toHaveLength(2);
        await farmForm.keepsChange(page);

        await page.evaluate(() => {
            delete document.documentElement.dataset.refused;
        });
        await page
            .getByRole('button', { name: farmForm.save, exact: true })
            .click();
        await expect(page.getByText('Spremljeno.')).toBeVisible();
        await leave.click();
        await expect(page.getByText('Stranica zaliha')).toBeVisible();
        expect(questions).toHaveLength(2);
    });
}
