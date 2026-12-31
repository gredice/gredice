import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { BillingPagesHarness } from '../playwright/BillingPagesHarness';

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.billingCalls ?? '[]'),
    );

const steps = [
    {
        name: 'invoicePending',
        label: 'Zaključaj',
        question: 'Zaključati ponudu PON-2026-7?',
        explanation: 'više ne možeš uređivati ni obrisati',
        confirm: 'Zaključaj ponudu',
        call: ['status', 2, 'sent'],
    },
    {
        name: 'invoiceLocked',
        label: 'Označi kao plaćeno',
        question: 'Označiti ponudu PON-2026-7 kao plaćenu?',
        explanation:
            'plaćeno 26,20 €. Ponudu nakon toga više ne možeš otkazati',
        confirm: 'Označi kao plaćeno',
        call: ['status', 3, 'paid'],
    },
    {
        name: 'invoicePaid',
        label: 'Stvori račun',
        question: 'Stvoriti račun za ponudu PON-2026-7?',
        explanation: 'fiskalni račun na 26,20 €',
        confirm: 'Stvori račun',
        call: ['receipt', 4],
    },
    {
        name: 'receiptPending',
        label: 'Fiskaliziraj račun',
        question: 'Fiskalizirati račun 2026-12?',
        explanation: 'Račun na 26,20 € šalje se Poreznoj upravi',
        confirm: 'Fiskaliziraj račun',
        call: ['fiscalize', 1],
    },
] as const;

for (const { name, label, question, explanation, confirm, call } of steps) {
    test(`"${label}" names the record and runs only after "yes"`, async ({
        mount,
        page,
    }) => {
        await mount(<BillingPagesHarness page={name} />);
        const button = page.getByRole('button', { name: label, exact: true });

        await button.click();
        const dialog = page.getByRole('alertdialog', { name: question });
        await expect(dialog).toContainText(explanation);
        await dialog.getByRole('button', { name: 'Odustani' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(button).toBeEnabled();
        expect(await calls(page)).toEqual([]);

        await button.click();
        await dialog.getByRole('button', { name: confirm }).click();
        await expect(button).toBeEnabled();
        expect(await calls(page)).toEqual([call]);
    });
}

test('an offer whose lines do not add up to its amount says so', async ({
    mount,
    page,
}) => {
    const component = await mount(
        <BillingPagesHarness page="invoiceWrongSum" />,
    );
    const warning = page.getByRole('alert');
    await expect(warning).toHaveText(
        'Stavke ne daju spremljeni iznos. Spremljeno je 30,00 €, a stavke zajedno daju 26,20 €. Provjeri stavke prije zaključavanja, plaćanja ili izrade računa.',
    );

    await component.update(<BillingPagesHarness page="invoicePending" />);
    await expect(page.getByRole('button', { name: 'Zaključaj' })).toBeVisible();
    await expect(warning).toHaveCount(0);
});

test('a step that fails says why next to its button', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="receiptPending" />);
    await page.evaluate(() => {
        document.documentElement.dataset.billingError =
            'Račun nije fiskaliziran.';
    });

    await page.getByRole('button', { name: 'Fiskaliziraj račun' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Fiskaliziraj račun' })
        .click();
    await expect(page.getByRole('alert')).toHaveText(
        'Račun nije fiskaliziran.',
    );
});

test('a confirmed receipt does not offer to report it again', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="receiptConfirmed" />);

    await expect(page.getByText('made-up-jir')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Fiskaliziraj račun' }),
    ).toHaveCount(0);
});

test('a double click makes one offer for the transaction and shows progress', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="transaction" />);

    await page.getByRole('button', { name: 'Generiraj ponudu' }).dblclick();
    await expect(
        page.getByRole('button', { name: 'Generiranje…' }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Generiraj ponudu' }),
    ).toBeEnabled();
    expect(await calls(page)).toEqual([['generate', 5]]);
});

test('the breadcrumb arrow on a new offer keeps the typed text', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="invoiceCreate" />);
    await page.getByLabel('Naziv *').fill('Ivo Ivić');

    await page
        .getByRole('button', { name: 'Prikaži podizbornik za Ponude' })
        .click();
    await expect(
        page.getByRole('menuitem', { name: 'Transakcije' }),
    ).toBeVisible();
    await expect(page.getByLabel('Naziv *')).toHaveValue('Ivo Ivić');
});

for (const [name, section] of [
    ['invoiceCreate', 'Ponude'],
    ['invoiceEdit', 'Ponude'],
    ['previews', 'Pregledi dokumenata'],
    ['reconciliation', 'Usklađenje naplate'],
] as const) {
    test(`the breadcrumb arrow on ${name} opens its menu and stays`, async ({
        mount,
        page,
    }) => {
        await mount(<BillingPagesHarness page={name} />);
        const location = page.url();

        await page
            .getByRole('button', { name: `Prikaži podizbornik za ${section}` })
            .click();
        await expect(
            page.getByRole('menuitem', { name: 'Transakcije' }),
        ).toBeVisible();
        expect(page.url()).toBe(location);
        await expect(page.locator('a button')).toHaveCount(0);
    });
}
