import { expect, test } from '@playwright/experimental-ct-react';
import { PayoutRequestForm } from './PayoutRequestForm';

test('a farmer checks the farm and full amount before a single request and can open its receipt', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const requests: unknown[][] = [];
    await mount(
        <PayoutRequestForm
            farmId={11}
            farmName="Polje"
            currency="EUR"
            availableBalance={30}
            totalPending={10}
            requestAction={async (...values) => {
                requests.push(values);
                return 123;
            }}
        />,
    );
    await page.getByRole('button', { name: 'Zatraži isplatu' }).click();
    const dialog = page.getByRole('dialog', { name: 'Zahtjev za isplatu' });
    await expect(dialog.getByText('Polje')).toBeVisible();
    await dialog.getByLabel('Napomena po želji').fill('  Smjena  ');
    expect(requests).toEqual([]);
    await dialog.getByRole('button', { name: /Zatraži 30,00/ }).click();
    await expect(
        page.getByRole('link', { name: 'Prikaži zahtjev u povijesti' }),
    ).toHaveAttribute('href', '#isplata-123');
    expect(requests).toEqual([[11, 30, 'EUR', 'Smjena']]);
    await expect(
        page.getByRole('button', { name: 'Zatraži isplatu' }),
    ).toHaveCount(0);
});

test('a pending request with zero available balance cannot be resubmitted', async ({
    mount,
    page,
}) => {
    await mount(
        <PayoutRequestForm
            farmId={11}
            farmName="Polje"
            currency="EUR"
            availableBalance={0}
            totalPending={30}
            requestAction={async () => 123}
        />,
    );
    await expect(page.getByText('Zahtjev je u obradi.')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Zatraži isplatu' }),
    ).toHaveCount(0);
});
