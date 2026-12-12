import { expect, test } from '@playwright/experimental-ct-react';
import { PlantStateRequestForm } from './[raisedBedId]/PlantStateRequestForm';

for (const width of [320, 390, 1024]) {
    test(`status choices fit and require confirmation with original field identity at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 568 });
        await mount(
            <PlantStateRequestForm
                raisedBedId={498}
                positionIndex={11}
                currentStatus="sowed"
                legacyTarget={{
                    kind: 'field',
                    raisedBedId: 498,
                    positionIndex: 11,
                    plantCycleEventId: 612,
                    expectedPlantSortId: 83,
                }}
            />,
        );
        const trigger = page.getByRole('button', {
            name: 'Zatraži promjenu stanja',
        });
        await trigger.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        const submit = page.getByRole('button', { name: 'Pošalji zahtjev' });
        await expect(submit).toBeDisabled();
        await page.getByRole('button', { name: 'Natrag' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await trigger.focus();
        await page.keyboard.press('Enter');
        await page.getByText('Ostala stanja').click();
        await page.getByRole('radio', { name: 'Uklonjena' }).check();
        await page
            .getByRole('radio', { name: 'Proklijala', exact: true })
            .check();
        expect(
            await page.evaluate(() => window.plantStateTest?.submission),
        ).toBeUndefined();
        await submit.click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect(
            await page.evaluate(() => window.plantStateTest?.submission),
        ).toEqual({
            raisedBedId: '498',
            positionIndex: '11',
            plantCycleEventId: '612',
            expectedStatus: 'sowed',
            expectedPlantSortId: '83',
            status: 'sprouted',
        });
        await expect(page.getByRole('status')).toContainText(
            'Zatražena promjena · Proklijala',
        );
        await expect(trigger).toHaveCount(0);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
    });
}

test('errors remain visible and active requests prevent duplicate submission', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => {
        window.plantStateTest = { fail: true };
    });
    const component = await mount(
        <PlantStateRequestForm
            raisedBedId={498}
            positionIndex={11}
            currentStatus="sowed"
        />,
    );
    await page.getByRole('button', { name: 'Zatraži promjenu stanja' }).click();
    await page.getByRole('radio', { name: 'Proklijala', exact: true }).check();
    await page.getByRole('button', { name: 'Pošalji zahtjev' }).click();
    await expect(page.getByRole('alert')).toHaveText(
        'Promjena nije spremljena. Pokušajte ponovno.',
    );
    await page.keyboard.press('Escape');
    await component.update(
        <PlantStateRequestForm
            raisedBedId={498}
            positionIndex={11}
            currentStatus="sowed"
            pendingRequestedStatus="sprouted"
        />,
    );
    await expect(
        page.getByRole('button', { name: 'Zatraži promjenu stanja' }),
    ).toHaveCount(0);
    await expect(
        page.getByText('Zatražena promjena · Proklijala'),
    ).toBeVisible();
});

for (const width of [320, 1024]) {
    test(`selected planting submits exact identity and only valid transitions at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 800 });
        await mount(
            <PlantStateRequestForm
                raisedBedId={9}
                positionIndex={12}
                currentStatus="sowed"
                selectedIdentity={{
                    kind: 'selected',
                    plantingId: 921,
                    expectedPlantSortId: 83,
                    expectedLifecycleVersionEventId: 456,
                }}
            />,
        );
        await page
            .getByRole('button', { name: 'Zatraži promjenu stanja' })
            .click();
        await expect(
            page.getByRole('radio', { name: 'Nije proklijala' }),
        ).toBeVisible();
        await expect(page.getByRole('radio')).toHaveCount(2);
        await page
            .getByRole('radio', { name: 'Proklijala', exact: true })
            .check();
        await page.getByRole('button', { name: 'Pošalji zahtjev' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect(
            await page.evaluate(() => window.plantStateTest?.submission),
        ).toEqual({
            raisedBedId: '9',
            positionIndex: '12',
            status: 'sprouted',
            plantingId: '921',
            expectedPlantSortId: '83',
            expectedLifecycleVersionEventId: '456',
        });
    });
}
