import { expect, test } from '@playwright/experimental-ct-react';
import { SocialIntegrationsOverviewStory } from './SocialIntegrationsOverviewStory';

test('leaving a changed account asks first, a saved one does not', async ({
    mount,
    page,
}) => {
    await page.route('**/admin/settings', (route) =>
        route.fulfill({ contentType: 'text/html', body: 'Popis integracija' }),
    );
    const prompts: string[] = [];
    page.on('dialog', async (dialog) => {
        prompts.push(dialog.message());
        await dialog.dismiss();
    });
    await mount(<SocialIntegrationsOverviewStory mode="edit" />);
    const label = page.getByLabel('Naziv računa');
    const back = page.getByRole('link', { name: 'Integracije' });
    const save = page.getByRole('button', { name: 'Spremi promjene' });

    await label.fill('Povrće');
    await back.click();
    expect(prompts).toHaveLength(1);
    await expect(label).toHaveValue('Povrće');

    await save.click();
    await expect(
        page.getByRole('status').filter({ hasText: 'barem jedno' }),
    ).toBeVisible();
    await back.click();
    expect(prompts).toHaveLength(2);
    await expect(label).toHaveValue('Povrće');

    await page.getByLabel('Zajednica na Redditu').fill('gardening');
    await save.click();
    await expect(
        page.getByRole('status').filter({ hasText: 'spremljen' }),
    ).toBeVisible();
    await back.click();
    await expect(page.getByText('Popis integracija')).toBeVisible();
    expect(prompts).toHaveLength(2);
});

test('a new account opens without a question after saving', async ({
    mount,
    page,
}) => {
    const asksOnLeaving = () =>
        page.evaluate(
            () =>
                !window.dispatchEvent(
                    new Event('beforeunload', { cancelable: true }),
                ),
        );
    await mount(<SocialIntegrationsOverviewStory mode="add" />);
    expect(await asksOnLeaving()).toBe(false);

    await page.getByLabel('Naziv računa').fill('Povrće');
    await page.getByLabel('Zajednica na Redditu').fill('gardening');
    expect(await asksOnLeaving()).toBe(true);

    await page.getByRole('button', { name: 'Dodaj račun' }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-saved-account-url',
        '/admin/settings/integrations/social/reddit/42',
    );
    expect(await asksOnLeaving()).toBe(false);
});
