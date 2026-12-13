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
    await expect(page.getByRole('status')).toContainText('su spremljene');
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
    await page.getByText('Upute za administratora').click();
    await expect(
        page.getByText('SOCIAL_PROVIDER_REDDIT_BRAND_MAIN_ACCESS_TOKEN'),
    ).toBeVisible();
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(360);
    const label = page.getByLabel('Naziv računa');
    const key = page.getByLabel('Ključ računa');
    await label.fill('Povrće');
    await expect(key).toHaveValue('povrce');
    await key.fill('nova');
    await expect(
        page.getByText('SOCIAL_PROVIDER_REDDIT_NOVA_ACCESS_TOKEN'),
    ).toBeVisible();
    const save = page.getByRole('button', { name: 'Dodaj račun' });
    await save.click();
    await expect(
        page.getByRole('status').filter({ hasText: 'barem jedno' }),
    ).toBeVisible();
    await expect(label).toHaveValue('Povrće');
    await expect(key).toHaveValue('nova');
    await page
        .getByLabel('Zajednica na Redditu')
        .fill('https://www.reddit.com/r/gardening/');
    await expect(
        page.getByRole('link', { name: 'Otvori zajednicu' }),
    ).toHaveAttribute('href', 'https://www.reddit.com/r/gardening/');
    await page
        .getByRole('button', { name: 'Dopusti objave samo u ovoj zajednici' })
        .click();
    await expect(page.getByLabel('Dopuštene zajednice')).toHaveValue(
        'gardening',
    );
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
    await page.getByText('Dopuštene zajednice').click();
    await page.getByLabel('Dopuštene zajednice').fill('gardening\ngredice');
    await page.getByRole('combobox', { name: 'Status' }).click();
    await page.getByRole('option', { name: 'Aktivan' }).click();
    await page.getByRole('button', { name: 'Spremi promjene' }).click();
    await expect(
        page.getByRole('status').filter({ hasText: 'spremljen' }),
    ).toBeVisible();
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

test('imports only service account data, guides calendar sharing and allows manual entry', async ({
    page,
    mount,
}) => {
    await mount(<SocialIntegrationsOverviewStory />);
    await page.getByText('Google kalendar', { exact: true }).click();
    const json = page.locator('input[type=file]');
    const email = 'demo@project.iam.gserviceaccount.com';
    const file = {
        name: 'example.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
            JSON.stringify({
                type: 'service_account',
                client_email: email,
                private_key:
                    '-----BEGIN PRIVATE KEY-----\nZGVtbw==\n-----END PRIVATE KEY-----\n',
            }),
        ),
    };
    await json.setInputFiles({ ...file, buffer: Buffer.from('{}') });
    await expect(page.getByRole('alert')).toContainText('client_email');
    await expect(
        page.getByLabel('E-adresa Google servisnog računa'),
    ).toHaveValue('sync@example.com');
    await json.setInputFiles(file);
    await expect(
        page.locator('section').filter({ hasText: 'Podijeli kalendar' }),
    ).toContainText(email);
    await expect(page.getByLabel('Privatni ključ')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('ZGVtbw');
    await page.getByRole('button', { name: 'Odustani od uvoza' }).click();
    await expect(
        page.getByLabel('E-adresa Google servisnog računa'),
    ).toHaveValue('sync@example.com');
    await json.setInputFiles(file);
    await page.getByRole('button', { name: 'Spremi promjene' }).click();
    await expect(page.getByRole('status')).toContainText('su spremljene');
    await expect(page.locator('html')).toHaveAttribute(
        'data-saved-calendar',
        JSON.stringify({
            fields: ['calendarId', 'clientEmail', 'privateKey'],
            hasKey: true,
            hasFile: false,
        }),
    );
    await expect(page.getByLabel('Privatni ključ')).toHaveValue('');
    await expect(
        page.getByLabel('E-adresa Google servisnog računa'),
    ).toHaveValue(email);
});

test('builds a LinkedIn author from a choice or pasted URN', async ({
    page,
    mount,
}) => {
    await mount(
        <SocialIntegrationsOverviewStory mode="add" provider="linkedin" />,
    );
    await page.getByLabel('ID organizacije').fill('12345');
    await expect(
        page.getByText('urn:li:organization:12345', { exact: true }),
    ).toBeVisible();
    await page.getByRole('radio', { name: 'Osobni profil' }).check();
    await page.getByLabel('ID člana').fill('abc23');
    await expect(
        page.getByText('urn:li:person:abc23', { exact: true }),
    ).toBeVisible();
    await page.getByLabel('ID člana').fill('urn:li:organization:56789');
    await expect(page.getByRole('radio', { name: 'Tvrtka' })).toBeChecked();
    await expect(page.getByLabel('ID organizacije')).toHaveValue('56789');
    await page.getByLabel('Naziv računa').fill('Vrt');
    await page.getByRole('button', { name: 'Dodaj račun' }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-saved-social-account',
        /urn:li:organization:56789/,
    );
});

test('assembles a Google Business location from the two API results', async ({
    page,
    mount,
}) => {
    await mount(
        <SocialIntegrationsOverviewStory
            mode="add"
            provider="google_business"
        />,
    );
    await page.getByLabel('ID poslovnog računa').fill('accounts/123');
    await page.getByLabel('ID lokacije').fill('locations/456');
    await expect(
        page.getByText('accounts/123/locations/456', { exact: true }),
    ).toBeVisible();
    await page.getByLabel('ID lokacije').fill('accounts/444/locations/999');
    await expect(page.getByLabel('ID poslovnog računa')).toHaveValue('444');
    await expect(page.getByLabel('ID lokacije')).toHaveValue('999');
});

test('Threads supports either the token owner or an explicit profile', async ({
    page,
    mount,
}) => {
    await mount(
        <SocialIntegrationsOverviewStory mode="add" provider="threads" />,
    );
    await expect(page.getByRole('radio', { name: 'Moj profil' })).toBeChecked();
    await expect(page.getByText('me', { exact: true }).last()).toBeVisible();
    await page.getByRole('radio', { name: 'Unesi ID' }).check();
    await page.getByLabel('ID Threads profila').fill('56789');
    await expect(page.getByText('56789', { exact: true })).toBeVisible();
});

for (const [provider, label, query] of [
    [
        'instagram',
        'ID Instagram računa',
        'me/accounts?fields=name,instagram_business_account',
    ],
    ['facebook', 'ID Facebook stranice', 'me/accounts?fields=name,id'],
] as const) {
    test(
        provider +
            ' guides the admin to the correct Graph field and rejects a handle',
        async ({ mount, page }) => {
            await mount(
                <SocialIntegrationsOverviewStory
                    mode="add"
                    provider={provider}
                />,
            );
            await expect(page.getByText(query, { exact: true })).toBeVisible();
            await page.getByLabel(label).fill('@gredice');
            await expect(page.getByRole('alert')).toContainText('Kopiraj');
            await page.getByLabel(label).fill('789456123');
            await expect(page.getByRole('alert')).toHaveCount(0);
            await expect(
                page.getByText('789456123', { exact: true }),
            ).toBeVisible();
        },
    );
}

for (const [provider, label, url] of [
    ['x', 'Korisničko ime na mreži X', 'https://x.com/gredice'],
    ['tiktok', 'TikTok profil autora', 'https://www.tiktok.com/@gredice'],
] as const) {
    test(
        provider +
            ' previews the profile and checks server settings without saving',
        async ({ mount, page }) => {
            await mount(
                <SocialIntegrationsOverviewStory
                    mode="add"
                    provider={provider}
                />,
            );
            await page.getByLabel(label).fill(url);
            await expect(
                page.getByRole('link', { name: 'Otvori profil' }),
            ).toHaveAttribute('href', url);
            const verify = page.getByRole('button', {
                name: 'Provjeri postavke poslužitelja',
            });
            await expect(verify).toBeDisabled();
            await page.getByLabel('Naziv računa').fill('Gredice');
            await verify.click();
            const result = page.getByRole('status', {
                name: 'Provjera postavki',
            });
            await expect(result).toContainText(
                'Poslužitelj ima potrebne postavke',
            );
            if (provider === 'tiktok') {
                await expect(result).toContainText(
                    'TikTok kanal povezan je s Bufferom.',
                );
                await expect(result).not.toContainText('Samo ja');
                await expect(
                    page.getByRole('link', { name: 'Otvori kanale u Bufferu' }),
                ).toHaveAttribute(
                    'href',
                    'https://publish.buffer.com/settings/channels',
                );
                await expect(
                    page.getByRole('link', {
                        name: 'Otvori API postavke Buffera',
                    }),
                ).toHaveAttribute(
                    'href',
                    'https://publish.buffer.com/settings/api',
                );
                await page.getByText('Upute za administratora').click();
                await expect(
                    page.getByText(
                        'SOCIAL_PROVIDER_TIKTOK_GREDICE_BUFFER_API_KEY',
                        { exact: true },
                    ),
                ).toBeVisible();
                await page.getByLabel(label).fill('@odspojen');
                await verify.click();
                await expect(result).toContainText(
                    'Ponovno poveži TikTok kanal',
                );
                await expect(result).not.toContainText('ima potrebne postavke');
            } else
                await expect(
                    page.getByText(/https:\/\/x.com\/gredice\/status/),
                ).toBeVisible();
            await page.getByLabel(label).fill('@drugi');
            await expect(result).toBeEmpty();
            await expect(page.locator('html')).not.toHaveAttribute(
                'data-saved-social-account',
            );
        },
    );
}

test('WhatsApp distinguishes the recipient from a missing sender ID', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mount(
        <SocialIntegrationsOverviewStory mode="add" provider="whatsapp" />,
    );
    await page.getByLabel('Broj primatelja').fill('+385 91 123 4567');
    await page
        .getByRole('button', { name: 'Dopusti slanje samo na ovaj broj' })
        .click();
    await expect(page.getByLabel('Dopušteni brojevi primatelja')).toHaveValue(
        '385911234567',
    );
    await page.getByLabel('Naziv računa').fill('Gredice');
    await page
        .getByRole('button', { name: 'Provjeri postavke poslužitelja' })
        .click();
    await expect(
        page.getByRole('status', { name: 'Provjera postavki' }),
    ).toContainText('Nedostaje PHONE_NUMBER_ID');
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
});

for (const provider of ['instagram', 'facebook'] as const) {
    test(`${provider} checks a Buffer channel and preserves direct settings separately`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({
            width: provider === 'instagram' ? 390 : 1024,
            height: 900,
        });
        await mount(
            <SocialIntegrationsOverviewStory mode="add" provider={provider} />,
        );
        const direct = page.getByLabel(
            provider === 'instagram'
                ? 'ID Instagram računa'
                : 'ID Facebook stranice',
        );
        await direct.fill('12345');
        await page.getByRole('radio', { name: 'Putem Buffera' }).check();
        await expect(page.getByText('Graph API Explorer')).toHaveCount(0);
        const field = page.getByLabel('Poveznica na kanal u Bufferu');
        await expect(field).toHaveValue('');
        await field.fill('12345');
        await expect(page.getByRole('alert')).toContainText('Bufferu');
        const url =
            'https://publish.buffer.com/channels/0123456789abcdef12345678/settings';
        await field.fill(url);
        await expect(
            page.getByRole('link', { name: 'Otvori kanal', exact: true }),
        ).toHaveAttribute('href', url);
        await page.getByLabel('Naziv računa').fill('Gredice');
        await page
            .getByRole('button', { name: 'Provjeri postavke poslužitelja' })
            .click();
        const result = page.getByRole('status', { name: 'Provjera postavki' });
        await expect(result).toContainText(
            provider === 'instagram'
                ? 'Instagram kanal povezan'
                : 'Facebook kanal povezan',
        );
        await expect(result).not.toContainText('Direct Post');
        await page.getByRole('radio', { name: 'Izravno putem Mete' }).check();
        await expect(direct).toHaveValue('12345');
        await expect(result).not.toContainText('kanal povezan');
        const verify = page.getByRole('button', {
            name: 'Provjeri postavke poslužitelja',
        });
        await verify.click();
        await expect(result).toContainText('Meta je potvrdila pristup.');
        await expect(result).toContainText('Poslužitelj ima potrebne postavke');
        await direct.fill('99999');
        await expect(result).not.toContainText('Meta je potvrdila pristup.');
        await verify.click();
        await expect(result).toContainText('Meta nije potvrdila pristup.');
        await expect(result).toContainText('Potrebna je dodatna priprema');
        await page.getByRole('radio', { name: 'Putem Buffera' }).check();
        await expect(field).toHaveValue(url);
    });
}
