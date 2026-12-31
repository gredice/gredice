import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import {
    ApprovePayoutForm,
    RejectPayoutForm,
} from '../app/admin/farmers/payouts/ApprovePayoutForm';
import { MarkAsPaidForm } from '../app/admin/farmers/payouts/MarkAsPaidForm';
import { PriceRow } from '../app/admin/farmers/prices/PriceForm';

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.payoutCalls ?? '[]'),
    );

const price = {
    farmId: 3,
    farmName: 'Gredice Sjever',
    entityTypeName: 'operation',
    entityId: 42,
    label: 'Zalijevanje',
    currentPrice: { id: 7, pricePerUnit: '2.50', currency: 'eur' },
};

test('removing a price names the task, the price and what follows, and only then removes it', async ({
    mount,
    page,
}) => {
    await mount(<PriceRow {...price} />);
    const remove = page.getByRole('button', { name: 'Ukloni', exact: true });

    await remove.click();
    const dialog = page.getByRole('alertdialog', {
        name: 'Ukloniti cijenu za „Zalijevanje”?',
    });
    await expect(dialog).toContainText('2.50€ za farmu „Gredice Sjever”');
    await expect(dialog).toContainText('ne računa u stanje farmera');
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);
    await expect(page.getByRole('spinbutton')).toHaveValue('2.50');

    await remove.click();
    await dialog.getByRole('button', { name: 'Ukloni cijenu' }).click();
    await expect(page.getByRole('spinbutton')).toHaveValue('');
    expect(await calls(page)).toEqual([['deletePrice', 7]]);
});

test('removing a price names the general farm price when there is one', async ({
    mount,
    page,
}) => {
    await mount(
        <PriceRow
            {...price}
            fallbackPrice={{ id: 8, pricePerUnit: '1.20', currency: 'eur' }}
        />,
    );

    await page.getByRole('button', { name: 'Ukloni', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(
        'vrijedi opća cijena farme za radnje, 1.20€',
    );
    await expect(dialog).not.toContainText('ne računa u stanje farmera');
});

test('rejecting a payout names the farmer and the amount, and only then rejects it', async ({
    mount,
    page,
}) => {
    await mount(
        <RejectPayoutForm
            id={12}
            requestedAmount="120.00"
            farmerName="Ivo Ivić"
        />,
    );
    const reject = page.getByRole('button', { name: 'Odbij', exact: true });
    await page.getByRole('textbox').fill(' Nedostaje račun ');

    await reject.click();
    const dialog = page.getByRole('alertdialog', {
        name: 'Odbiti isplatu od 120.00€ za „Ivo Ivić”?',
    });
    await expect(dialog).toContainText('Farmer će dobiti obavijest.');
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await calls(page)).toEqual([]);

    await reject.click();
    await dialog.getByRole('button', { name: 'Odbij isplatu' }).click();
    await expect
        .poll(() => calls(page))
        .toEqual([['reject', 12, 'Nedostaje račun']]);
});

test('a rejection that fails says so next to the button', async ({
    mount,
    page,
}) => {
    await mount(
        <RejectPayoutForm
            id={12}
            requestedAmount="120.00"
            farmerName="Ivo Ivić"
        />,
    );
    await page.evaluate(() => {
        document.documentElement.dataset.payoutFails = 'yes';
    });

    await page.getByRole('button', { name: 'Odbij', exact: true }).click();
    await page.getByRole('button', { name: 'Odbij isplatu' }).click();
    await expect(page.getByRole('alert')).toHaveText(
        'Isplata nije odbijena. Pokušaj ponovno.',
    );
});

test('approving and paying say that the farmer is notified', async ({
    mount,
    page,
}) => {
    const notice = page.getByText('Farmer će dobiti obavijest.');
    const approve = await mount(
        <ApprovePayoutForm id={12} requestedAmount="120.00" />,
    );
    await expect(notice).toBeVisible();
    await approve.unmount();

    await mount(<MarkAsPaidForm id={12} farmerName="Ivo Ivić" />);
    await expect(notice).toHaveCount(0);
    await page.getByRole('button', { name: 'Označi plaćenim' }).click();
    await expect(notice).toBeVisible();
});
