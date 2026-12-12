import { expect, test } from '@playwright/experimental-ct-react';
import { SocialPublishingStory } from './SocialPublishingStory';

test('shows only connected channels, queue dates and links to filtered history', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="queue" />);
    await expect(page.getByText('Ostale platforme')).toHaveCount(0);
    await expect(
        page.getByRole('link', { name: 'Uredi račun Gredice' }),
    ).toHaveAttribute('href', '/admin/settings/integrations/social/tiktok/1');
    await expect(
        page.getByRole('link', { name: /Red objava 2/ }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
        page.getByRole('link', { name: /Neuspjelo 1/ }),
    ).toHaveAttribute('href', '/admin/social-publishing?account=1&view=failed');
    await expect(page.getByText('13:30')).toBeVisible();
    await expect(
        page.getByRole('link', { name: 'Otvori video' }),
    ).toHaveAttribute('href', 'https://example.com/vrt.mp4');
    await page.getByRole('button', { name: /Gredice.*TikTok/ }).click();
    await expect(
        page.getByRole('menuitem', { name: 'Svi kanali' }),
    ).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=all&view=queue',
    );
    await expect(
        page.getByRole('menuitem', { name: 'Upravljaj kanalima' }),
    ).toHaveAttribute('href', '/admin/settings#integration-settings');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Obradi red' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('sve kanale');
    await confirm.getByRole('button', { name: 'Obradi red' }).click();
    await expect(page.getByRole('status')).toContainText('Red je obrađen.');
    for (const width of [820, 390, 360]) {
        await page.setViewportSize({ width, height: 800 });
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
    }
});

test('schedules for the connected account with the browser time zone and keeps media URLs after errors', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<SocialPublishingStory />);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Zakaži objavu' }).click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByRole('combobox', { name: 'Račun', exact: true }),
    ).toContainText('TikTok');
    await expect(dialog.getByLabel('Tip objave')).toContainText('Slika');
    await expect(dialog.getByLabel('Profil')).toHaveValue('@gredice');
    const body = page.getByLabel('Sadržaj objave');
    await body.fill('Greška');
    await page.getByRole('button', { name: 'Poveznice' }).click();
    await page
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/berba.jpg');
    await page.getByRole('button', { name: /Poveznice 1/ }).click();
    await page.getByLabel('Zakazano vrijeme').fill('2030-07-14T12:15');
    const submit = dialog.getByRole('button', { name: 'Zakaži', exact: true });
    await submit.click();
    await expect(page.getByRole('alert')).toHaveText('Provjeri sadržaj.');
    await expect(body).toHaveValue('Greška');
    await body.fill('Berba');
    await submit.click();
    await expect(page.getByRole('status')).toContainText(
        'Objava je spremljena.',
    );
    const data = await page.locator('html').getAttribute('data-post');
    expect(JSON.parse(data ?? '{}')).toMatchObject({
        body: 'Berba',
        provider: 'tiktok',
        providerAccountKey: 'gredice',
        postType: 'image',
        destination: '@gredice',
        mediaUrls: 'https://example.com/berba.jpg',
        intent: 'schedule',
        scheduledAt: await page.evaluate(() =>
            new Date('2030-07-14T12:15').toISOString(),
        ),
    });
    await page.getByRole('button', { name: 'Nova objava' }).click();
    await expect(body).toHaveValue('');
    await expect(
        dialog.getByRole('button', { name: 'Dodaj u red' }),
    ).toBeVisible();
    await expect(page.getByLabel('Zakazano vrijeme')).toBeHidden();
    await expect(page.getByLabel('Zakazano vrijeme')).toBeDisabled();
});

test('planner opens for its own platform and changing the delivery method never submits', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="plan" />);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Platforma')).toContainText('Instagram');
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveValue('Iz planera');
    await dialog.getByLabel('Instagram User ID').fill('12345');
    await dialog.getByRole('button', { name: 'Način slanja' }).click();
    await page.getByRole('menuitem', { name: 'Objavi sada' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
    await dialog.getByRole('button', { name: 'Objavi sada' }).click();
    await expect(page.getByRole('status')).toContainText(
        'Objava je spremljena.',
    );
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ),
    ).toMatchObject({
        provider: 'instagram',
        intent: 'publish',
        providerAccountKey: 'default',
        body: 'Iz planera',
    });
});

test('manual destinations remain accessible without any connected accounts', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="manual" />);
    await expect(
        page.getByRole('link', { name: 'Poveži račun' }),
    ).toHaveAttribute('href', '/admin/settings#integration-settings');
    await page.getByRole('button', { name: 'Nova objava' }).click();
    await page.getByLabel('Subreddit').fill('gardening');
    await page.getByLabel('Naslov', { exact: true }).fill('Vrt');
    await page.getByRole('button', { name: 'Dodaj u red' }).click();
    await expect(page.getByRole('status')).toContainText(
        'Objava je spremljena.',
    );
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ),
    ).toMatchObject({
        intent: 'queue',
        provider: 'reddit',
        postType: 'text',
        destination: 'gardening',
        title: 'Vrt',
    });
});

test('requires a channel choice for multiple accounts and preserves a draft across rotation and delivery changes', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<SocialPublishingStory mode="multiple" />);
    await page.getByRole('button', { name: 'Zakaži objavu' }).click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByRole('combobox', { name: 'Račun', exact: true }),
    ).toContainText('Odaberi račun');
    await expect(dialog.getByRole('button', { name: 'Zakaži' })).toBeDisabled();
    await dialog.getByRole('combobox', { name: 'Račun', exact: true }).click();
    await page.getByRole('option', { name: /Vrt/ }).click();
    await expect(dialog.getByLabel('Facebook Page ID')).toHaveValue('12345');
    await dialog.getByLabel('Zakazano vrijeme').fill('2030-07-14T12:15');
    await dialog.getByLabel('Sadržaj objave').fill('Berba');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveValue('Berba');
    for (const name of ['Dodaj u red', 'Zakaži']) {
        await dialog.getByRole('button', { name: 'Način slanja' }).click();
        await page.getByRole('menuitem', { name }).click();
    }
    await expect(dialog.getByLabel('Zakazano vrijeme')).toHaveValue(
        '2030-07-14T12:15',
    );
    await dialog.getByRole('button', { name: 'Odustani' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: 'Odbaci' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
});
