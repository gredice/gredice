import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { RaisedBedActionsMenuHarness } from '../playwright/RaisedBedActionsMenuHarness';

async function mockMerge(page: Page, result: unknown) {
    const requests: unknown[] = [];
    await page.route('**/merge-raised-beds-test-action', async (route) => {
        requests.push(Object.fromEntries(route.request().postDataJSON()));
        await route.fulfill({ json: result });
    });
    return requests;
}

async function typeBedId(page: Page) {
    await page.getByRole('button', { name: 'Više opcija' }).click();
    const bedId = page.getByLabel('ID gredice za spajanje');
    await bedId.fill('12');
    return bedId;
}

test('merging beds asks first and "Odustani" changes nothing', async ({
    mount,
    page,
}) => {
    const requests = await mockMerge(page, { success: true, message: 'Ne' });
    await mount(<RaisedBedActionsMenuHarness />);
    const bedId = await typeBedId(page);

    await bedId.press('Enter');
    await page.getByRole('button', { name: 'Spoji gredice' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(
        dialog.getByRole('heading', {
            name: 'Spojiti gredicu #12 u gredicu „Sunčana” (#34)?',
        }),
    ).toBeVisible();
    await expect(dialog).toContainText('Gredica #12');
    await expect(dialog).toContainText('To se ne može poništiti.');

    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog).toBeHidden();
    await expect(bedId).toHaveValue('12');
    expect(requests).toEqual([]);
});

test('confirming merges the typed bed into the open one', async ({
    mount,
    page,
}) => {
    const message = 'Gredica 12 uspješno je spojena u gredicu 34.';
    const requests = await mockMerge(page, { success: true, message });
    await mount(<RaisedBedActionsMenuHarness />);
    await typeBedId(page);

    await page.getByRole('button', { name: 'Spoji gredice' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Spoji gredice' })
        .click();
    await expect(page.getByText(message)).toBeVisible();
    expect(requests).toEqual([
        { sourceRaisedBedId: '12', targetRaisedBedId: '34' },
    ]);
});

test('a refused merge says why', async ({ mount, page }) => {
    const message =
        'Gredice se mogu spojiti samo ako imaju istu fizičku oznaku.';
    await mockMerge(page, { success: false, message });
    await mount(<RaisedBedActionsMenuHarness />);
    await typeBedId(page);

    await page.getByRole('button', { name: 'Spoji gredice' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Spoji gredice' })
        .click();
    await expect(page.getByRole('alert')).toHaveText(message);
});
