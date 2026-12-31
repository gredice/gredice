import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { FarmSlackChannelForm } from '../app/admin/farms/[farmId]/FarmSlackChannelForm';
import { FarmSnowAccumulationForm } from '../app/admin/farms/[farmId]/FarmSnowAccumulationForm';
import { RefreshedFormHarness } from '../playwright/RefreshedFormHarness';

const farmPage = (
    <main>
        <a href="/admin/inventory">Zalihe</a>
        <FarmSlackChannelForm farmId={3} slackChannelId="C1" />
        <FarmSnowAccumulationForm farmId={3} snowAccumulation={0} />
    </main>
);

test.beforeEach(({ page }) =>
    page.route('**/admin/inventory', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis zaliha' }),
    ),
);

const leave = (page: Page) =>
    page.getByRole('link', { name: 'Zalihe' }).click();

/** Answers every question the same way and lists them all. */
function answer(page: Page, leaves: boolean) {
    const questions: string[] = [];
    page.on('dialog', async (dialog) => {
        questions.push(dialog.type());
        await (leaves ? dialog.accept() : dialog.dismiss());
    });
    return questions;
}

async function sendChannel(page: Page, value: string) {
    await page.getByLabel('Slack kanal').fill(value);
    await page.getByRole('button', { name: 'Spremi kanal' }).click();
    await expect(
        page.getByRole('button', { name: /Spremanje…$/ }),
    ).toBeDisabled();
}

for (const refused of [false, true]) {
    test(`text typed while a save runs is asked about, also after a ${refused ? 'refused' : 'good'} save`, async ({
        mount,
        page,
    }) => {
        await mount(farmPage);
        if (refused) {
            await page.evaluate(() => {
                document.documentElement.dataset.refused = 'yes';
            });
        }
        const questions = answer(page, false);
        const channel = page.getByLabel('Slack kanal');

        await sendChannel(page, 'C2');
        await channel.fill('C23');
        await leave(page);
        expect(questions).toEqual(['confirm']);

        await expect(
            page.getByText(refused ? 'Nije spremljeno.' : 'Spremljeno.'),
        ).toBeVisible();
        await leave(page);
        expect(questions).toEqual(['confirm', 'confirm']);
        await expect(channel).toHaveValue('C23');

        // What was sent is saved only after a good save.
        await channel.fill('C2');
        await leave(page);
        await expect(page.getByText('Popis zaliha')).toBeVisible({
            visible: !refused,
        });
        expect(questions).toHaveLength(refused ? 3 : 2);
    });
}

test('leaving while a save runs does not ask about what was sent', async ({
    mount,
    page,
}) => {
    await mount(farmPage);
    const questions = answer(page, false);

    await sendChannel(page, 'C2');
    await leave(page);

    await expect(page.getByText('Popis zaliha')).toBeVisible();
    expect(questions).toEqual([]);
});

for (const leaves of [false, true]) {
    test(`two changed forms ask once, and "${leaves ? 'leave' : 'stay'}" counts`, async ({
        mount,
        page,
    }) => {
        await mount(farmPage);
        const before = page.url();
        await page.evaluate(() => history.pushState({}, '', '?farma=3'));
        const farm = page.url();
        const questions = answer(page, leaves);
        await page.getByLabel('Slack kanal').fill('C2');
        await page.getByLabel('Snijeg (cm)').fill('5');

        // The browser takes the page back only after the script has ended.
        await page.evaluate(() => {
            setTimeout(() => history.back(), 0);
        });
        await expect.poll(() => questions).toEqual(['confirm']);
        await expect(page).toHaveURL(leaves ? before : farm);

        await leave(page);
        await expect(page.getByText('Popis zaliha')).toBeVisible({
            visible: leaves,
        });
        expect(questions).toEqual(['confirm', 'confirm']);
    });
}

test('a form that was only clicked does not ask after another form changes it', async ({
    mount,
    page,
}) => {
    await mount(<RefreshedFormHarness />);
    const questions = answer(page, false);

    await page.getByLabel('Bilješke').click();
    await page.getByLabel('Promjena').fill('0');
    await page.getByRole('button', { name: 'Dodaj događaj' }).click();
    await expect(page.getByLabel('Količina')).toHaveValue('0');
    await leave(page);

    await expect(page.getByText('Popis zaliha')).toBeVisible();
    expect(questions).toEqual([]);
});

test('typed text still asks after another form changes the page', async ({
    mount,
    page,
}) => {
    await mount(<RefreshedFormHarness />);
    const questions = answer(page, false);

    await page.getByLabel('Bilješke').fill('Nova bilješka');
    await page.getByLabel('Promjena').fill('0');
    await page.getByRole('button', { name: 'Dodaj događaj' }).click();
    await expect(page.getByLabel('Količina')).toHaveValue('0');
    await leave(page);

    expect(questions).toEqual(['confirm']);
    await expect(page.getByLabel('Bilješke')).toHaveValue('Nova bilješka');
});

for (const dialogRole of ['dialog', 'alertdialog'] as const) {
    test(`what the ${dialogRole} puts into the form is an unsaved change`, async ({
        mount,
        page,
    }) => {
        await mount(<RefreshedFormHarness dialogRole={dialogRole} />);
        const questions = answer(page, false);

        await page.getByLabel('Bilješke').click();
        await page.getByRole('button', { name: 'Umetni sliku' }).click();
        await expect(page.getByRole('status')).toHaveText('mrkva.jpg');
        await leave(page);

        expect(questions).toEqual(['confirm']);
    });
}
