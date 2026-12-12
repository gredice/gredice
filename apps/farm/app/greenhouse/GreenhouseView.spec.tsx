import { expect, test } from '@playwright/experimental-ct-react';
import { GreenhouseView } from './GreenhouseView';
import { daysSinceSowing } from './greenhouseModel';

const plant = {
    key: 'planting-1-2-3',
    crop: 'Paprika',
    name: 'Paprika žuta slatka vrlo dugog naziva',
    coverUrl: undefined,
    positionNumbers: [1, 2, 4, 5],
    status: 'sprouted',
    inGreenhouse: true,
    bedId: 25,
    physicalId: 'A5',
    bedName: 'Rasadnik',
    hasSproutedDate: true,
    days: 21,
    transplant: true,
};
const items = [
    plant,
    {
        ...plant,
        key: 'field-4-5-6',
        name: 'Paprika crvena',
        physicalId: '12',
        bedId: 26,
        days: 12,
        hasSproutedDate: false,
        status: 'sowed',
        transplant: false,
    },
    {
        ...plant,
        key: 'field-41-52-63',
        name: 'Crvena rajčica',
        crop: 'Rajčica',
        days: null,
        hasSproutedDate: false,
        status: 'planned',
        transplant: false,
    },
];

for (const width of [320, 390, 768, 1280]) {
    test(`shows one compact row per seedling including multi-field plots at ${width}px`, async ({
        mount,
        page,
    }, testInfo) => {
        await page.setViewportSize({ width, height: 844 });
        await mount(<GreenhouseView items={items} />);
        const header = page.locator('header');
        await expect(header).toContainText('3 sadnje');
        const picker = header.getByRole('button', {
            name: 'Prikaz – Po biljci',
        });
        expect((await picker.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        for (const select of await page.getByRole('combobox').all()) {
            expect((await select.boundingBox())?.height).toBeGreaterThanOrEqual(
                44,
            );
        }
        await expect(page.getByRole('link')).toHaveCount(3);
        await page.screenshot({
            path: testInfo.outputPath(`green-${width}.png`),
            fullPage: true,
        });
        const row = page.getByRole('link').first();
        await expect(row).toContainText('Gredica A5 · Polja 1, 2, 4, 5');
        await expect(row).toContainText(plant.name);
        await expect(row).toContainText('21 dan od sijanja');
        await expect(row).toContainText('Proklijala');
        await expect(row).toContainText('Presađivanje');
        await expect(row).toHaveAttribute('href', /plant=planting-1-2-3/);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
    });
}

test('greenhouse combines grouping, no sprout date, sort order and crop search, and retains filters on planting links', async ({
    mount,
    page,
}) => {
    await mount(<GreenhouseView items={items} />);
    await page
        .getByRole('combobox', { name: 'Redoslijed' })
        .selectOption('newest');
    await expect(page.getByRole('link').first()).toContainText(
        'Paprika crvena',
    );
    await page.getByRole('combobox', { name: 'Stanje' }).selectOption('noDate');
    await expect(page.getByRole('link')).toHaveCount(2);
    await page.getByRole('searchbox').fill('rajcica');
    await expect(page.getByRole('link')).toHaveCount(1);
    await expect(page.locator('header')).toContainText('1 od 3');
    await page.getByRole('button', { name: 'Prikaz – Po biljci' }).click();
    await page.getByRole('menuitemradio', { name: 'Po gredici' }).click();
    await expect(
        page.getByRole('heading', { name: /Gredica A5/ }),
    ).toBeVisible();
    const href = await page
        .getByRole('link', { name: /Crvena rajčica/ })
        .getAttribute('href');
    expect(
        Object.fromEntries(new URL(href ?? '', page.url()).searchParams),
    ).toMatchObject({
        from: 'greenhouse',
        q: 'rajcica',
        view: 'bed',
        status: 'noDate',
        order: 'newest',
        plant: 'field-41-52-63',
    });
});

test('counts days since sowing by Zagreb calendar date across daylight saving', () => {
    expect(
        daysSinceSowing(
            new Date('2026-03-28T22:30:00Z'),
            new Date('2026-03-29T22:15:00Z'),
        ),
    ).toBe(2);
    expect(daysSinceSowing(undefined, new Date())).toBeNull();
});

test('empty greenhouse and no matches have separate visible states', async ({
    mount,
    page,
}) => {
    const view = await mount(<GreenhouseView items={[]} />);
    await expect(page.getByRole('status')).toContainText(
        'Trenutno nema biljaka u stakleniku.',
    );
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await view.update(<GreenhouseView items={[plant]} />);
    await expect(page.locator('header')).toContainText('1 sadnja');
    await page.getByRole('searchbox').fill('Nema me');
    await expect(page.getByRole('status')).toContainText('Nema rezultata.');
    await page.getByRole('searchbox').clear();
    await expect(page.getByRole('link')).toHaveCount(1);
});
