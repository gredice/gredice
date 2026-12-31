import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { BillingPagesHarness } from '../playwright/BillingPagesHarness';

const leaveQuestion =
    'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?';

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.billingCalls ?? '[]'),
    );

/** Stays on the page whenever it asks, and lists what it asked. */
function stayAndList(page: Page) {
    const asked: string[] = [];
    page.on('dialog', async (dialog) => {
        asked.push(dialog.message());
        await dialog.dismiss();
    });
    return asked;
}

const description = (page: Page, line: number) =>
    page.getByLabel(`Opis, stavka ${line}`);
const quantity = (page: Page, line: number) =>
    page.getByLabel(`Količina, stavka ${line}`);
const price = (page: Page, line: number) =>
    page.getByLabel(`Jedinična cijena (€), stavka ${line}`);

async function linkPayment(page: Page, payment: string) {
    await page.getByRole('button', { name: /Poveži transakciju/ }).click();
    await page.getByText(payment).click();
}

async function setLookupError(page: Page, message?: string) {
    await page.evaluate((error) => {
        document.documentElement.dataset.billingLookupError = error ?? '';
    }, message);
}

test('saving sends every changed, new and kept line, and moves on without asking', async ({
    mount,
    page,
}) => {
    await page.route('**/admin/inventory', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis zaliha' }),
    );
    const asked = stayAndList(page);
    await mount(<BillingPagesHarness page="invoiceEdit" />);

    await quantity(page, 1).fill('3');
    await price(page, 1).fill('3.33');
    await page.getByRole('button', { name: 'Ukloni stavku 2' }).click();
    await page.getByRole('button', { name: 'Dodaj stavku' }).click();
    await description(page, 2).fill('Berba');
    await price(page, 2).fill('0.1');
    await page.getByText('PDV isključen').click();
    await expect(page.getByLabel('Ukupno (€), stavka 1')).toHaveValue('9.99');
    await expect(page.getByText('€10.09')).toBeVisible();
    await expect(page.getByText('€2.52')).toBeVisible();
    await expect(page.getByText('€12.61')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByRole('button', { name: 'Ažuriraj ponudu' }).dblclick();

    await expect(page.getByLabel('Otvoreno')).toHaveText('/admin/invoices/1');
    expect(await calls(page)).toEqual([
        [
            'update',
            expect.objectContaining({
                id: 1,
                updatedAt: '2026-12-01T00:00:00.000Z',
                vatEnabled: true,
                items: [
                    {
                        id: 71,
                        description: 'Salata',
                        quantity: '3',
                        unitPrice: '3.33',
                    },
                    { description: 'Berba', quantity: '1', unitPrice: '0.1' },
                ],
            }),
        ],
    ]);

    await page.getByRole('link', { name: 'Zalihe' }).click();
    await expect(page.getByText('Popis zaliha')).toBeVisible();
    expect(asked).toEqual([]);
});

test('a failed save says why and keeps everything that was typed', async ({
    mount,
    page,
}) => {
    const asked = stayAndList(page);
    await mount(<BillingPagesHarness page="invoiceEdit" />);
    await page.evaluate(() => {
        document.documentElement.dataset.billingError =
            'Ponuda više ne postoji.';
    });

    await price(page, 1).fill('4.5');
    await page.getByRole('button', { name: 'Dodaj stavku' }).click();
    await description(page, 3).fill('Berba');
    await page.getByPlaceholder('Dodatne napomene...').fill('Nova napomena');
    await page.getByRole('button', { name: 'Ažuriraj ponudu' }).click();

    await expect(page.getByRole('alert')).toHaveText(
        'Ponuda nije spremljena. Ponuda više ne postoji.',
    );
    await expect(price(page, 1)).toHaveValue('4.5');
    await expect(description(page, 3)).toHaveValue('Berba');
    await expect(page.getByPlaceholder('Dodatne napomene...')).toHaveValue(
        'Nova napomena',
    );
    await expect(
        page.getByRole('button', { name: 'Ažuriraj ponudu' }),
    ).toBeEnabled();
    await expect(page.getByLabel('Otvoreno')).toHaveText('');

    await page.getByRole('link', { name: 'Odustani' }).click();
    expect(asked).toEqual([leaveQuestion]);
});

test('the form warns while its lines do not add up to the saved amount', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="invoiceWrongSumEdit" />);
    const warning = page.getByRole('alert');

    await expect(warning).toHaveText(
        'Stavke ne daju spremljeni iznos. Spremljeno je 30,00 €, a stavke zajedno daju 26,20 €. Spremanjem ponuda dobiva zbroj stavki.',
    );
    await price(page, 2).fill('21');
    await expect(warning).toContainText('stavke zajedno daju 27,20 €');
    await price(page, 2).fill('23.8');
    await expect(warning).toHaveCount(0);
});

test('an offer cannot be saved without the customer email', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="invoiceEdit" />);

    await page.getByLabel('Email *').fill('');
    await page.getByRole('button', { name: 'Ažuriraj ponudu' }).click();

    await expect(page.getByLabel('Email *')).toBeFocused();
    expect(await calls(page)).toEqual([]);
});

test('an offer from a cart has its quantities, prices and total', async ({
    mount,
    page,
}) => {
    const asked = stayAndList(page);
    await mount(<BillingPagesHarness page="invoiceCreate" />);
    await page.getByLabel('Account ID').fill('account-test');
    await page.getByRole('button', { name: /Poveži košaricu/ }).click();
    await expect(page.getByText('15,95 €')).toBeVisible();
    await page.getByText('Košarica #12').click();

    await expect(description(page, 1)).toHaveValue('Salata');
    await expect(quantity(page, 1)).toHaveValue('3');
    await expect(price(page, 1)).toHaveValue('3.99');
    await expect(quantity(page, 2)).toHaveValue('2');
    await expect(price(page, 2)).toHaveValue('1.99');
    await expect(page.getByText('€15.95').last()).toBeVisible();

    await page.getByRole('link', { name: 'Zalihe' }).click();
    expect(asked).toEqual([leaveQuestion]);

    await page.route('**/admin/invoices', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis ponuda' }),
    );
    await page.getByRole('button', { name: 'Kreiraj ponudu' }).click();
    await expect(page.getByText('Popis ponuda')).toBeVisible();
    expect(asked).toHaveLength(1);
});

test('an offer from a payment has its amount in euros', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="invoiceCreate" />);
    await linkPayment(page, 'pi_test');

    await expect(price(page, 1)).toHaveValue('26.20');
    await expect(page.getByRole('combobox', { name: 'Valuta' })).toHaveText(
        'EUR (€)',
    );
});

test('an offer never keeps the name and email of another customer', async ({
    mount,
    page,
}) => {
    const accountId = page.getByLabel('Account ID');
    const name = page.getByLabel('Naziv *');
    const email = page.getByLabel('Email', { exact: true });

    await mount(<BillingPagesHarness page="invoiceCreate" />);
    await linkPayment(page, 'pi_test');
    await expect(name).toHaveValue('Ana Anić');
    await expect(name).toBeDisabled();

    await setLookupError(page, 'Nisi prijavljen kao admin.');
    await linkPayment(page, 'pi_ivo');
    await expect(page.getByRole('alert')).toHaveText(
        'Podaci kupca nisu učitani. Nisi prijavljen kao admin.',
    );
    await expect(accountId).toHaveValue('account-ivo');
    await expect(name).toHaveValue('');
    await expect(email).toHaveValue('');
    await expect(name).toBeEnabled();

    await setLookupError(page);
    await linkPayment(page, 'pi_ivo');
    await expect(name).toHaveValue('Ivo Ivić');
    await expect(email).toHaveValue('ivo@example.com');
    await expect(page.getByRole('alert')).toHaveCount(0);

    // An account nobody has says nothing, because every letter asks.
    await accountId.fill('account-iv');
    await expect(name).toHaveValue('');
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an unlocked customer goes with the next account, typed text stays', async ({
    mount,
    page,
}) => {
    const name = page.getByLabel('Naziv *');
    const email = page.getByLabel('Email', { exact: true });
    await mount(<BillingPagesHarness page="invoiceCreate" />);
    await linkPayment(page, 'pi_test');
    await page.getByRole('button', { name: 'Ručno uređivanje' }).click();
    await email.fill('racuni@example.com');

    await setLookupError(page, 'Nisi prijavljen kao admin.');
    await linkPayment(page, 'pi_ivo');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(name).toHaveValue('');
    await expect(email).toHaveValue('racuni@example.com');

    // The same name, but typed for this account.
    await name.fill('Ana Anić');
    await linkPayment(page, 'pi_ivo');
    await expect(name).toHaveValue('Ana Anić');
});

for (const end of ['answered', 'lost']) {
    test(`a lookup that is ${end} late does not touch the customer chosen since`, async ({
        mount,
        page,
    }) => {
        const accountId = page.getByLabel('Account ID');
        const name = page.getByLabel('Naziv *');
        await mount(<BillingPagesHarness page="invoiceCreate" />);
        await page.evaluate(() => {
            document.documentElement.dataset.billingLookupWaits = 'yes';
        });
        await accountId.fill('account-test');
        await accountId.fill('account-ivo');
        await expect(name).toHaveValue('Ivo Ivić');

        await page.evaluate((event) => {
            window.dispatchEvent(new Event(event));
        }, `lookup-${end}`);
        await accountId.press('End');
        await expect(name).toHaveValue('Ivo Ivić');
        await expect(page.getByRole('alert')).toHaveCount(0);
    });
}

test('a cart item without a known price has to be priced before saving', async ({
    mount,
    page,
}) => {
    await mount(<BillingPagesHarness page="invoiceCreate" />);
    await page.getByLabel('Account ID').fill('account-test');
    await page.getByRole('button', { name: /Poveži košaricu/ }).click();
    await expect(page.getByText('Cijena nepoznata')).toBeVisible();
    await page.getByText('Košarica #13').click();
    const note = page.getByText(
        'Cijena nije poznata. Upiši je prije spremanja.',
    );

    await expect(price(page, 2)).toHaveValue('');
    await expect(price(page, 2)).toHaveAccessibleDescription(
        'Cijena nije poznata. Upiši je prije spremanja.',
    );
    await expect(note).toHaveCount(1);
    await page.getByRole('button', { name: 'Kreiraj ponudu' }).click();
    await expect(price(page, 2)).toBeFocused();
    expect(await calls(page)).toEqual([]);

    await price(page, 2).fill('1.5');
    await expect(note).toHaveCount(0);
    await page.route('**/admin/invoices', (route) =>
        route.fulfill({ status: 204 }),
    );
    await page.getByRole('button', { name: 'Kreiraj ponudu' }).click();
    await expect.poll(() => calls(page)).toHaveLength(1);
});

for (const name of ['invoiceCreate', 'invoiceEdit'] as const) {
    test(`leaving ${name} asks only when something changed`, async ({
        mount,
        page,
    }) => {
        await page.route('**/admin/inventory', (route) =>
            route.fulfill({ contentType: 'text/html', body: 'Popis zaliha' }),
        );
        const asked = stayAndList(page);
        await mount(<BillingPagesHarness page={name} />);
        const customer = page.getByLabel('Naziv *');
        const original = await customer.inputValue();
        const menuLink = page.getByRole('link', { name: 'Zalihe' });

        await customer.fill('Ivo Ivić');
        await menuLink.click();
        await page.getByRole('link', { name: 'Odustani' }).click();
        expect(asked).toEqual([leaveQuestion, leaveQuestion]);
        await expect(customer).toHaveValue('Ivo Ivić');

        await customer.fill(original);
        await menuLink.click();
        await expect(page.getByText('Popis zaliha')).toBeVisible();
        expect(asked).toHaveLength(2);
    });
}
