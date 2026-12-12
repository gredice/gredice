import { expect, test } from '@playwright/experimental-ct-react';
import { SocialIntegrationsOverviewStory } from './SocialIntegrationsOverviewStory';

const longAccountKey =
    'urn:li:organization:123456789012345678901234567890123456789012345';

// 820px is a tablet with the admin navigation collapsed, where the overview
// shows two columns; 390px is a phone, where it shows one.
for (const width of [820, 390]) {
    test(`keeps a long account key clear of its chevron at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await mount(<SocialIntegrationsOverviewStory />);

        const linkedIn = page
            .getByRole('heading', { name: 'LinkedIn' })
            .locator('xpath=ancestor::section[1]');
        const key = linkedIn.getByText(longAccountKey);
        const row = linkedIn.getByRole('link', { name: /Uredi račun Gredice/ });
        await expect(row).toHaveAttribute(
            'href',
            '/admin/settings/integrations/social/linkedin/1',
        );
        const configure = row.locator('svg');
        // Measure the text itself: text that overflows does not grow its box.
        const keyTextBox = await key.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const rect = range.getBoundingClientRect();
            return {
                left: rect.left,
                right: rect.right,
                top: rect.top,
                bottom: rect.bottom,
            };
        });
        const [configureBox, tileBox] = await Promise.all([
            configure.boundingBox(),
            linkedIn.boundingBox(),
        ]);
        if (!configureBox || !tileBox) {
            throw new Error('Expected the account row to be measurable');
        }

        const besideButton =
            keyTextBox.top < configureBox.y + configureBox.height &&
            configureBox.y < keyTextBox.bottom;
        if (besideButton) {
            expect(keyTextBox.right).toBeLessThanOrEqual(configureBox.x);
        }
        // The key and the chevron both stay inside their platform tile.
        expect(keyTextBox.right).toBeLessThanOrEqual(tileBox.x + tileBox.width);
        expect(configureBox.x + configureBox.width).toBeLessThanOrEqual(
            tileBox.x + tileBox.width,
        );

        const twoColumns = tileBox.width < width / 2;
        expect(twoColumns).toBe(width === 820);
    });
}

test('separates configured accounts and keeps the existing calendar key optional', async ({
    mount,
    page,
}) => {
    await mount(<SocialIntegrationsOverviewStory />);
    await expect(page.getByRole('link', { name: /Uredi račun/ })).toHaveCount(
        3,
    );
    await expect(page.getByText('Treba prijavu')).toBeVisible();
    await expect(page.getByText('Onemogućen')).toBeVisible();
    await expect(
        page.getByRole('link', { name: /Dodaj račun – Reddit/ }),
    ).toHaveAttribute(
        'href',
        '/admin/settings/integrations/social/reddit/install',
    );
    const header = page
        .locator('summary')
        .filter({ hasText: 'Google kalendar' });
    await expect(header).toContainText('delivery@example.com');
    await header.press('Enter');
    const key = page.getByLabel('Privatni ključ');
    await expect(key).toHaveValue('');
    await expect(key).not.toHaveAttribute('required');
    await key.fill('test');
    await header.click();
    await expect(key).toBeHidden();
    await header.click();
    await expect(key).toHaveValue('test');
    await page.getByRole('button', { name: 'Spremi promjene' }).click();
    await expect(page.getByRole('status')).toContainText('uspješno povezan');
    await expect(key).toHaveValue('');
});

test('add account keeps drafts after errors and opens the saved account', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mount(<SocialIntegrationsOverviewStory mode="add" />);
    await expect(
        page.getByRole('link', { name: 'Integracije' }),
    ).toHaveAttribute('href', '/admin/settings#integration-settings');
    await page.getByText('Postojeći računi (2)').click();
    await expect(
        page.getByRole('link', { name: /Uredi račun Vrt/ }),
    ).toHaveAttribute('href', '/admin/settings/integrations/social/reddit/3');
    await page.getByText('Koraci za povezivanje').click();
    await expect(page.getByRole('list').first()).toBeVisible();
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(360);
    const label = page.getByLabel('Naziv računa');
    const key = page.getByLabel('Ključ računa');
    await label.fill('Povrće');
    await key.fill('nova');
    const save = page.getByRole('button', { name: 'Dodaj račun' });
    await save.click();
    await expect(page.getByRole('status')).toContainText('barem jedno');
    await expect(label).toHaveValue('Povrće');
    await expect(key).toHaveValue('nova');
    await page.getByLabel('Zadano odredište').fill('gardening');
    await save.click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-saved-account-url',
        '/admin/settings/integrations/social/reddit/42',
    );
});

test('edits a configured account without changing its key', async ({
    mount,
    page,
}) => {
    await mount(<SocialIntegrationsOverviewStory mode="edit" />);
    await expect(page.getByLabel('Ključ računa')).not.toBeEditable();
    await page.getByLabel('Dopuštena odredišta').fill('gardening\ngredice');
    await page.getByRole('combobox', { name: 'Status' }).click();
    await page.getByRole('option', { name: 'Aktivan' }).click();
    await page.getByRole('button', { name: 'Spremi promjene' }).click();
    await expect(page.getByRole('status')).toContainText('spremljen');
    const saved = await page
        .locator('html')
        .getAttribute('data-saved-social-account');
    expect(JSON.parse(saved ?? '{}')).toMatchObject({
        id: '2',
        provider: 'reddit',
        providerAccountKey: 'brand-main',
        status: 'active',
        allowedDestinations: 'gardening\ngredice',
    });
});
