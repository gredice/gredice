import { expect, test } from '@playwright/experimental-ct-react';
import { FarmScheduleListHarness } from '../../playwright/FarmScheduleListHarness';

test('defaults to beds and remembers the chosen view separately for each farmer', async ({
    mount,
    page,
}) => {
    const list = await mount(<FarmScheduleListHarness userId="first" />);
    const picker = list.getByRole('button', { name: /Grupiranje zadataka/ });
    await expect(picker).toHaveAccessibleName(/Po gredici/);
    await picker.click();
    await page.getByRole('menuitemradio', { name: 'Po radnji' }).click();
    await expect(picker).toHaveAccessibleName(/Po radnji/);
    await list.update(<FarmScheduleListHarness userId="second" />);
    await expect(picker).toHaveAccessibleName(/Po gredici/);
    await list.update(<FarmScheduleListHarness userId="first" />);
    await expect(picker).toHaveAccessibleName(/Po radnji/);
});

test('if device storage is unavailable, the farmer can still change views and sees a save error', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => {
        Storage.prototype.setItem = () => {
            throw new DOMException('Unavailable', 'QuotaExceededError');
        };
    });
    const list = await mount(<FarmScheduleListHarness />);
    const picker = list.getByRole('button', { name: /Grupiranje zadataka/ });
    await picker.click();
    await page.getByRole('menuitemradio', { name: 'Po radnji' }).click();
    await expect(picker).toHaveAccessibleName(/Po radnji/);
    await expect(list.getByRole('alert')).toContainText(
        'Prikaz nije spremljen',
    );
});
