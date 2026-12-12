import { expect, test } from '@playwright/experimental-ct-react';
import { RaisedBedOperationsHarness } from '../playwright/RaisedBedOperationsHarness';

test('bed history reveals older operations in order with the correct verification version', async ({
    mount,
    page,
}) => {
    await mount(<RaisedBedOperationsHarness />);
    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(25);
    await expect(rows.first()).toContainText('Radnja 100');
    await expect(rows.last()).toContainText('Radnja 76');
    await page.getByRole('button', { name: 'Učitaj još (26)' }).click();
    await expect(rows).toHaveCount(50);
    await page.getByRole('button', { name: 'Učitaj još (1)' }).click();
    await expect(rows).toHaveCount(51);
    await expect(rows.last()).toContainText('Radnja 50');
    await expect(page.getByRole('button', { name: /Učitaj još/ })).toHaveCount(
        0,
    );
    await rows.last().getByTitle('Verificiraj operaciju').click();
    await page
        .getByRole('button', { name: 'Verificiraj', exact: true })
        .click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-verified-operation',
        '[50,450]',
    );
});
