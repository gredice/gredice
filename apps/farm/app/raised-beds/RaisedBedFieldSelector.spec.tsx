import { expect, test } from '@playwright/experimental-ct-react';
import { RaisedBedFieldSelector } from './[raisedBedId]/RaisedBedFieldSelector';
import { matchesPlantOperation } from './plantTasks';

const tomato = {
    key: 'field-7-8-9',
    crop: 'Rajčica',
    name: 'Rajčica mini red cherry',
    coverUrl: undefined,
    positionNumbers: [8],
    status: 'harvested',
    inGreenhouse: false,
    requestedStatus: 'removed',
};
const squash = {
    ...tomato,
    key: 'planting-9-5-7',
    crop: 'Tikvica',
    name: 'Tikvica rana',
    positionNumbers: [4, 5, 7, 8],
    status: 'ready',
    requestedStatus: undefined,
};
const other = {
    ...tomato,
    key: 'planting-4-3-7',
    crop: 'Matovilac',
    name: 'Matovilac',
    status: 'sprouted',
    requestedStatus: undefined,
};
const positions = Array.from({ length: 18 }, (_, index) => 18 - index);
for (const width of [320, 390, 768, 1280]) {
    test(`mixed field shows each planting, its actual status and separate change request at ${width}px`, async ({
        mount,
        page,
    }, testInfo) => {
        await page.setViewportSize({ width, height: 844 });
        await mount(
            <div className="p-4">
                <RaisedBedFieldSelector
                    raisedBedId={61}
                    positions={positions}
                    recordedPositions={positions.slice(9)}
                    plants={[tomato, squash, other]}
                    initialPositions={[8]}
                    addons={[]}
                    filters={{}}
                />
            </div>,
        );
        await expect(
            page.getByRole('button', { name: 'Polje 18 · Bez zapisa' }),
        ).toBeDisabled();
        await expect(
            page.getByRole('button', { name: /Polje 8 · Rajčica/ }),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('link')).toHaveCount(3);
        const row = page.getByRole('link', { name: /Rajčica/ });
        await expect(row).toContainText('Ubrana');
        await expect(row).toContainText('Zatražena promjena · Uklonjena');
        await expect(page.getByText('Na čekanju')).toHaveCount(0);
        const multi = page.getByRole('link', { name: /Tikvica/ });
        await expect(multi).toContainText('Polja 4, 5, 7, 8');
        await expect(multi).toHaveAttribute('href', /plant=planting-9-5-7/);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.screenshot({
            path: testInfo.outputPath(`mixed-${width}.png`),
            fullPage: true,
        });
        await page.getByRole('button', { name: /Polje 4 · Tikvica/ }).click();
        await expect(page.getByRole('link')).toHaveCount(1);
        await expect(page.getByText('Spremna za berbu')).toBeVisible();
        await page.getByRole('button', { name: 'Polje 1 · Prazno' }).click();
        await expect(page.getByRole('link')).toHaveCount(0);
    });
}

test('tasks for selected plantings do not leak to a legacy crop sharing its anchor', () => {
    const operation = { plantingId: 45, raisedBedFieldId: 12 };
    const selected = { planting: { id: 45 }, legacyField: null };
    const legacy = { planting: null, legacyField: { id: 12 } };
    expect(matchesPlantOperation(operation, selected)).toBe(true);
    expect(matchesPlantOperation(operation, legacy)).toBe(false);
    expect(
        matchesPlantOperation({ ...operation, plantingId: null }, legacy),
    ).toBe(true);
    expect(
        matchesPlantOperation({ ...operation, plantingId: null }, selected),
    ).toBe(false);
});
