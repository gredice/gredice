import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { SurveyPagesHarness } from '../playwright/SurveyPagesHarness';
import { KnownPages } from '../src/KnownPages';

const sent = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.sent ?? '[]'),
    );
const letSurveysBeSaved = (page: Page) =>
    page.evaluate(() => {
        document.documentElement.dataset.surveySaved = 'yes';
    });

/** Answers every "leave the page?" with "stay" and keeps the questions. */
function stayOnPage(page: Page) {
    const questions: string[] = [];
    page.on('dialog', async (dialog) => {
        questions.push(dialog.message());
        await dialog.dismiss();
    });
    return questions;
}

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

for (const view of ['create', 'design'] as const) {
    test(`the breadcrumb menu opens on the ${view} page and the typed text stays`, async ({
        mount,
        page,
    }) => {
        await mount(<SurveyPagesHarness view={view} />);
        const location = page.url();
        const questions = stayOnPage(page);
        const title = page.locator('[name=title]');
        await title.fill('Dostava u prosincu');

        await page
            .getByRole('button', { name: 'Prikaži podizbornik za Ankete' })
            .click();
        await expect(
            page.getByRole('menuitem', { name: 'Ankete' }),
        ).toBeVisible();
        await page.keyboard.press('Escape');

        await expect(title).toHaveValue('Dostava u prosincu');
        expect(page.url()).toBe(location);
        expect(questions).toEqual([]);
        await expect(
            page.getByRole('link', { name: 'Ankete', exact: true }),
        ).toHaveAttribute('href', KnownPages.Surveys);
    });
}

test('leaving a typed survey asks first, also after a failed save', async ({
    mount,
    page,
}) => {
    await page.route(`**${KnownPages.Inventory}`, (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Stranica zaliha' }),
    );
    await mount(<SurveyPagesHarness view="create" />);
    const location = page.url();
    const questions = stayOnPage(page);
    const leave = page.getByRole('link', { name: 'Zalihe', exact: true });
    const title = page.locator('[name=title]');

    await page.locator('[name=key]').fill('dostava');
    await title.fill('Dostava u prosincu');
    await leave.click();
    expect(questions).toEqual([
        'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
    ]);
    await expect(title).toHaveValue('Dostava u prosincu');

    await doubleClick(page, 'Spremi nacrt', 'Spremanje…');
    await expect(page.getByText('Nacrt nije spremljen.')).toBeVisible();
    await leave.click();
    expect(questions).toHaveLength(2);
    expect(page.url()).toBe(location);
    await expect(title).toHaveValue('Dostava u prosincu');

    await letSurveysBeSaved(page);
    await page.getByRole('button', { name: 'Spremi nacrt' }).click();
    await expect(page.getByText('Nacrt je spremljen.')).toBeVisible();
    await leave.click();
    await expect(page.getByText('Stranica zaliha')).toBeVisible();
    expect(questions).toHaveLength(2);
});

test('a saved survey does not ask until it is changed again', async ({
    mount,
    page,
}) => {
    const savedDraft = KnownPages.SurveyDesignEdit('anketa', 'verzija-3');
    await page.route(`**${KnownPages.SurveyDesign('anketa')}*`, (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Spremljeni nacrt' }),
    );
    await mount(<SurveyPagesHarness view="design" />);
    await letSurveysBeSaved(page);
    const questions = stayOnPage(page);
    const save = page.getByRole('button', { name: 'Spremi promjene nacrta' });

    await page.locator('[name=title]').fill('Dostava u prosincu');
    await save.click();
    await expect(page.getByText('Nacrt je spremljen.')).toBeVisible();
    // The questions are kept by the form itself, outside its named fields.
    await page.getByRole('button', { name: 'Kontakt', exact: true }).click();
    await page.getByRole('link', { name: 'Zalihe', exact: true }).click();
    expect(questions).toHaveLength(1);
    await expect(page.getByLabel('Zadana država telefona')).toBeVisible();

    await save.click();
    await expect.poll(() => sent(page)).toHaveLength(2);
    await expect(save).toBeEnabled();
    await page.getByRole('link', { name: 'Otvori spremljeni nacrt' }).click();
    await expect(page.getByText('Spremljeni nacrt')).toBeVisible();
    expect(page.url()).toContain(savedDraft);
    expect(questions).toHaveLength(1);
});

test('the question buttons wait while the survey is saved', async ({
    mount,
    page,
}) => {
    await mount(<SurveyPagesHarness view="design" />);
    await letSurveysBeSaved(page);
    const usable = () =>
        page
            .getByRole('button', {
                name: /^(Skala|Tekst|Kontakt|Gore|Dolje|Ukloni)$/,
            })
            .evaluateAll((buttons) =>
                buttons
                    .filter((button) => !button.matches(':disabled'))
                    .map((button) => button.textContent),
            );
    const all = [
        ...['Skala', 'Tekst', 'Kontakt'],
        ...['Dolje', 'Ukloni', 'Gore', 'Ukloni'],
    ];
    await page.getByRole('button', { name: 'Skala', exact: true }).click();
    await page.getByRole('button', { name: 'Tekst', exact: true }).click();
    expect(await usable()).toEqual(all);

    // A question removed now would not be sent, but would count as saved.
    await page.getByRole('button', { name: 'Spremi promjene nacrta' }).click();
    await expect.poll(usable).toEqual([]);
    await expect(page.getByText('Nacrt je spremljen.')).toBeVisible();
    expect(await usable()).toEqual(all);
});

test('a double click on the survey list and design buttons sends each once', async ({
    mount,
    page,
}) => {
    const list = await mount(<SurveyPagesHarness view="index" />);
    await doubleClick(page, 'Pripremi anketu dostave', 'Priprema…');
    await list.unmount();

    await mount(<SurveyPagesHarness view="design" />);
    await doubleClick(
        page,
        'Novi nacrt iz predloška · zadovoljstvo dostavom',
        'Izrada nacrta…',
    );
    await page.getByText('Objava v2').click();
    await doubleClick(page, 'Potvrdi objavu', 'Objavljivanje…');

    expect(await sent(page)).toEqual([
        ['seedSurvey', { publish: 'true' }],
        ['templateDraft', 'anketa'],
        ['publishSurvey', { surveyId: 'anketa', versionId: 'verzija-2' }],
    ]);
});

test('a response mark is sent once and only its own button shows progress', async ({
    mount,
    page,
}) => {
    await mount(<SurveyPagesHarness view="responses" />);
    await page.getByRole('button', { name: 'Označi riješenim' }).dblclick();
    await expect(page.getByRole('button', { name: /Spremanje…$/ })).toHaveCount(
        1,
    );
    await expect(
        page.getByRole('button', { name: 'Ukloni oznaku', exact: true }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Označi riješenim' }),
    ).toBeEnabled();

    await doubleClick(page, 'Ukloni oznaku', 'Spremanje…');
    expect(await sent(page)).toEqual([
        ['followUp', 'anketa', 'odgovor-1', 'done'],
        ['followUp', 'anketa', 'odgovor-1', 'none'],
    ]);
});
