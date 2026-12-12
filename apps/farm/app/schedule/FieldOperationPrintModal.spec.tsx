import type { FieldOperationLabelData } from '@gredice/label-printer';
import { expect, test } from '@playwright/experimental-ct-react';
import '../globals.css';
import { FieldOperationPrintHarness } from '../../playwright/FieldOperationPrintHarness';
import { FieldOperationPrintModal } from './FieldOperationPrintModal';

const firstLabel: FieldOperationLabelData = {
    raisedBedPhysicalId: 'A12',
    fieldLabel: '1',
    detailLabel: 'Berba',
    plantSortName: 'Salata',
    dateLabel: '02.08.2026.',
    traceUrl: 'https://gredice.com/t/123',
};

const labels: FieldOperationLabelData[] = [
    firstLabel,
    {
        raisedBedPhysicalId: 'A12',
        fieldLabel: '2',
        detailLabel: 'Berba',
        plantSortName: 'Rajčica',
        dateLabel: '02.08.2026.',
    },
    {
        raisedBedPhysicalId: 'A12',
        fieldLabel: '3',
        detailLabel: 'Berba',
        plantSortName: 'Paprika',
        dateLabel: '02.08.2026.',
    },
];

test('lets farmers exclude labels and restore the full print selection', async ({
    mount,
    page,
}) => {
    await mount(
        <FieldOperationPrintModal
            title="Ispis dnevnih etiketa"
            description="Odaberite etikete za ispis."
            labelData={labels}
            triggerLabel="Otvori etikete"
            printButtonLabel="Ispiši odabrane etikete"
        />,
    );

    await page.getByRole('button', { name: 'Otvori etikete' }).click();
    const dialog = page.getByRole('dialog', {
        name: 'Ispis dnevnih etiketa',
    });

    await expect(dialog.getByText('Odabrano 3 od 3')).toBeVisible();
    await expect(dialog.getByText('QR trag uključen')).toHaveCount(0);
    const secondLabel = dialog.getByRole('checkbox', {
        name: 'Uključi etiketu #2',
    });
    await expect(secondLabel).toBeChecked();

    await secondLabel.click();

    await expect(secondLabel).not.toBeChecked();
    await expect(dialog.getByText('Odabrano 2 od 3')).toBeVisible();
    await expect(
        dialog.getByRole('checkbox', { name: 'Odaberi sve' }),
    ).toHaveAttribute('aria-checked', 'mixed');

    await dialog.getByRole('checkbox', { name: 'Odaberi sve' }).click();

    await expect(secondLabel).toBeChecked();
    await expect(dialog.getByText('Odabrano 3 od 3')).toBeVisible();
});

test('supports clearing every label before choosing a retry subset', async ({
    mount,
    page,
}) => {
    await mount(
        <FieldOperationPrintModal
            title="Ponovni ispis etiketa"
            description="Odaberite etikete za ponovni ispis."
            labelData={labels}
            triggerLabel="Ponovi ispis"
            printButtonLabel="Ispiši odabrane etikete"
        />,
    );

    await page.getByRole('button', { name: 'Ponovi ispis' }).click();
    const dialog = page.getByRole('dialog', {
        name: 'Ponovni ispis etiketa',
    });

    await dialog.getByRole('checkbox', { name: 'Poništi sve' }).click();

    await expect(dialog.getByText('Odabrano 0 od 3')).toBeVisible();
    for (const position of [1, 2, 3]) {
        await expect(
            dialog.getByRole('checkbox', {
                name: `Uključi etiketu #${position}`,
            }),
        ).not.toBeChecked();
    }

    await dialog.getByRole('checkbox', { name: 'Uključi etiketu #3' }).click();

    await expect(dialog.getByText('Odabrano 1 od 3')).toBeVisible();
});

test('keeps identical duplicate labels independently selectable', async ({
    mount,
    page,
}) => {
    await mount(
        <FieldOperationPrintModal
            title="Odabir duplih etiketa"
            description="Odaberite primjerke za ispis."
            labelData={[firstLabel, firstLabel]}
            triggerLabel="Otvori duple etikete"
        />,
    );

    await page.getByRole('button', { name: 'Otvori duple etikete' }).click();
    const dialog = page.getByRole('dialog', {
        name: 'Odabir duplih etiketa',
    });
    const firstCheckbox = dialog.getByRole('checkbox', {
        name: 'Uključi etiketu #1',
    });
    const secondCheckbox = dialog.getByRole('checkbox', {
        name: 'Uključi etiketu #2',
    });

    await secondCheckbox.click();

    await expect(firstCheckbox).toBeChecked();
    await expect(secondCheckbox).not.toBeChecked();
    await expect(dialog.getByText('Odabrano 1 od 2')).toBeVisible();
});

test('prints the requested copies and records every trace in selected groups', async ({
    mount,
    page,
}) => {
    await mount(
        <FieldOperationPrintHarness
            labels={[
                { ...firstLabel, fieldLabel: '1-2', traceLinkIds: [101, 102] },
                { ...firstLabel, fieldLabel: '3-4', traceLinkIds: [103, 104] },
            ]}
        />,
    );
    await page.getByRole('button', { name: 'Otvori ispis grupe' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ispis grupe berbe' });
    await dialog
        .getByRole('spinbutton', { name: 'Broj primjeraka etikete #1' })
        .fill('3');
    await dialog
        .getByRole('spinbutton', { name: 'Broj primjeraka etikete #2' })
        .fill('2');
    await expect(
        dialog.getByRole('button', { name: 'Ispiši odabrane etikete (5)' }),
    ).toBeEnabled();
    await dialog.getByRole('checkbox', { name: 'Uključi etiketu #2' }).click();
    await expect(
        dialog.getByRole('spinbutton', { name: 'Broj primjeraka etikete #2' }),
    ).toBeDisabled();
    await dialog
        .getByRole('button', { name: 'Ispiši odabrane etikete (3)' })
        .click();
    await expect(page.getByLabel('Poslane etikete')).toHaveText(
        '["1-2","1-2","1-2"]',
    );
    await expect(page.getByLabel('Evidentirani tragovi')).toHaveText(
        '[101,102]',
    );
    await expect(
        dialog.getByText('Etikete su poslane na pisač.'),
    ).toBeVisible();
});

test('prints and records only the chosen farm when two beds share a number', async ({
    mount,
    page,
}) => {
    const farmLabels = [
        { ...firstLabel, farmId: 7, traceLinkId: 101 },
        { ...firstLabel, farmId: 8, traceLinkId: 102 },
    ];
    await mount(
        <FieldOperationPrintHarness labels={farmLabels} sowingLabelCount={0} />,
    );
    await page.getByRole('button', { name: 'Otvori ispis grupe' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ispis grupe berbe' });
    await dialog.getByRole('checkbox', { name: 'Poništi sve' }).click();
    await dialog
        .getByRole('checkbox', { name: 'Farma 8 · Gredica A12 Berba' })
        .click();
    await expect(
        dialog.getByRole('checkbox', { name: 'Farma 7 · Gredica A12 Berba' }),
    ).not.toBeChecked();
    await dialog
        .getByRole('button', { name: 'Ispiši odabrane etikete (1)' })
        .click();
    await expect(page.getByLabel('Poslane etikete')).toHaveText('["1"]');
    await expect(page.getByLabel('Evidentirani tragovi')).toHaveText('[102]');
});

test('selects a whole bed, previews on demand and retries trace recording without printing twice', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await mount(
        <FieldOperationPrintHarness
            failFirstTrace
            sowingLabelCount={1}
            labels={[
                firstLabel,
                {
                    ...firstLabel,
                    raisedBedPhysicalId: 'B4',
                    fieldLabel: '5-6',
                    traceLinkIds: [34, 35],
                },
                {
                    ...firstLabel,
                    raisedBedPhysicalId: 'B4',
                    fieldLabel: '7',
                    traceLinkId: 36,
                },
            ]}
        />,
    );
    await page.getByRole('button', { name: 'Otvori ispis grupe' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ispis grupe berbe' });
    const controls = dialog.locator(
        'button:visible, [role=checkbox]:visible, input[type=number]:visible, summary:visible',
    );
    expect(
        await controls.evaluateAll((elements) =>
            elements
                .filter((el) => {
                    const { height, width } = el.getBoundingClientRect();
                    return height < 44 || width < 44;
                })
                .map((el) => el.getAttribute('aria-label') ?? el.textContent),
        ),
    ).toEqual([]);
    await dialog.getByText('Pisač povezan').click();
    await expect(
        dialog.getByRole('button', { name: 'Osvježi stanje' }),
    ).toBeVisible();
    await dialog.getByText('Pisač povezan').click();
    await expect(dialog.locator('canvas')).toHaveCount(0);
    await dialog.getByRole('checkbox', { name: 'Poništi sve' }).click();
    await dialog.getByRole('checkbox', { name: 'Gredica B4 Berba' }).click();
    await dialog.getByRole('button', { name: /Salata.*5-6/ }).click();
    await expect(
        dialog.getByRole('img', { name: /Salata.*B4.*5-6/ }),
    ).toBeVisible();
    await dialog
        .getByRole('button', { name: 'Povećaj broj primjeraka etikete #2' })
        .click();
    await expect(dialog.getByText('Odabrano 2 od 3')).toBeVisible();
    await expect(dialog.getByText('Ukupno primjeraka · 3')).toBeVisible();
    await dialog
        .getByRole('button', { name: 'Ispiši odabrane etikete (3)' })
        .click();
    await expect(dialog.getByRole('alert')).toContainText(
        'evidencija ispisa nije spremljena',
    );
    await expect(dialog.getByRole('button', { name: /Ispiši/ })).toHaveCount(0);
    await dialog
        .getByRole('button', { name: 'Ponovi samo evidenciju' })
        .click();
    await expect(page.getByLabel('Broj ispisa')).toHaveText('1');
    await expect(page.getByLabel('Broj pokušaja evidencije')).toHaveText('2');
    await expect(page.getByLabel('Evidentirani tragovi')).toHaveText(
        '[34,35,36]',
    );
    await expect(
        dialog.getByText('Etikete su poslane na pisač.'),
    ).toBeVisible();
});
