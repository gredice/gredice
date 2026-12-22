import {
    type FarmLayout,
    resolveFarmLayout,
} from '@gredice/storage/farmLayout';
import { expect, test } from '@playwright/experimental-ct-react';
import { FarmGarden } from './FarmGarden';

test('saving a moved empty bed advances the revision and a conflict preserves the draft', async ({
    mount,
    page,
}) => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const farm = { id: 8, name: 'Polje', lat: 45, lon: 15 };
    const attempts: { id: number; layout: FarmLayout }[] = [];
    await mount(
        <FarmGarden
            farm={farm}
            farms={[farm]}
            initial={scene.layout}
            activeIds={scene.activeIds}
            crops={{ beds: [], visuals: [] }}
            onSave={async (id, layout) => {
                attempts.push({ id, layout });
                return attempts.length === 1 ? 'saved' : 'conflict';
            }}
        />,
    );
    await expect(page.getByRole('button', { name: 'Mreža' })).toHaveCount(0);
    await expect(page.getByText(/Aktivne:|Prazne:/)).toHaveCount(0);
    const save = page.getByRole('button', { name: 'Spremi' });
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Pomakni gredicu' }).click();
    await save.click();
    await expect(page.getByText('Spremljeno')).toBeVisible();
    expect(attempts[0]).toMatchObject({ id: farm.id, layout: { revision: 0 } });
    expect(attempts[0].layout.beds[1]).toMatchObject({
        physicalId: '2',
        x: -1,
        y: 0,
    });
    await page.getByRole('button', { name: 'Pomakni gredicu' }).click();
    await save.click();
    await expect(page.getByRole('alert')).toContainText(
        'Raspored se promijenio',
    );
    expect(attempts[1].layout.revision).toBe(1);
    await page.getByRole('button', { name: 'Poništi' }).click();
    await expect(save).toBeDisabled();
    await page
        .getByRole('button', { name: 'Izgubljen grafički kontekst' })
        .click();
    await expect(page.getByRole('alert')).toContainText(
        '3D prikaz farme nije dostupan',
    );
    await expect(page.getByRole('grid')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Mreža' })).toHaveCount(0);
});
