import { once } from 'node:events';
import { createServer } from 'node:http';
import { buffer } from 'node:stream/consumers';
import { expect, test } from '@playwright/experimental-ct-react';
import sharp from 'sharp';
import { SocialPublishingStory } from './SocialPublishingStory';

test('shows only connected channels, queue dates and links to filtered history', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="queue" />);
    await expect(page.getByText('Ostale platforme')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Planer objava' })).toHaveCount(
        0,
    );
    await expect(
        page.getByRole('link', { name: 'Uredi račun Gredice' }),
    ).toHaveAttribute('href', '/admin/settings/integrations/social/tiktok/1');
    await expect(
        page.getByRole('link', { name: /Red objava 2/ }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
        page.getByRole('link', { name: /Povijest.*Neuspjelo 1/ }),
    ).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=1&view=history',
    );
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
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Način slanja' }).click();
    await page.getByRole('menuitem', { name: 'Zakaži' }).click();
    await expect(
        dialog.getByRole('button', { name: /^TikTok/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
        dialog.getByRole('combobox', { name: 'Tip objave' }),
    ).toContainText('Slika');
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
        targets: [
            expect.objectContaining({
                provider: 'tiktok',
                providerAccountKey: 'gredice',
                postType: 'image',
                destination: '@gredice',
            }),
        ],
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
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/slika.jpg');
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
        targets: [
            expect.objectContaining({
                provider: 'instagram',
                providerAccountKey: 'default',
            }),
        ],
        intent: 'publish',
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
        targets: [
            expect.objectContaining({
                provider: 'reddit',
                postType: 'text',
                destination: 'gardening',
            }),
        ],
        title: 'Vrt',
    });
});

test('requires a channel choice for multiple accounts and preserves a draft across rotation and delivery changes', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<SocialPublishingStory mode="multiple" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByRole('button', { name: 'Odaberi kanale' }),
    ).toBeVisible();
    await expect(
        dialog.getByRole('button', { name: 'Dodaj u red' }),
    ).toBeDisabled();
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Vrt/ }).click();
    await dialog.getByRole('button', { name: 'Način slanja' }).click();
    await page.getByRole('menuitem', { name: 'Zakaži' }).click();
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

test('one schedule shares media and keeps separate captions and previews for two accounts', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1240, height: 840 });
    await mount(<SocialPublishingStory mode="multiple" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Gredice.*TikTok/ }).click();
    await dialog.getByRole('button', { name: 'Način slanja' }).click();
    await page.getByRole('menuitem', { name: 'Zakaži' }).click();
    const body = dialog.getByLabel('Sadržaj objave');
    await body.fill('Zajednička objava');
    await dialog.getByRole('button', { name: 'Dodaj kanal' }).click();
    await page.getByRole('menuitem', { name: /Vrt.*Facebook/ }).click();
    await dialog.getByRole('button', { name: 'Prilagodi za Facebook' }).click();
    await body.fill('Samo za Facebook');
    await expect(
        dialog.getByRole('article', { name: /Facebook/ }),
    ).toContainText('Samo za Facebook');
    await dialog.getByRole('button', { name: /^TikTok/ }).click();
    await expect(body).toHaveValue('Zajednička objava');
    await expect(dialog.getByRole('article', { name: /TikTok/ })).toContainText(
        'Zajednička objava',
    );
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    const media = 'https://example.com/vrt.mp4';
    await dialog.getByLabel('Poveznice na medije').fill(media);
    await expect(
        dialog.getByRole('combobox', { name: 'Tip objave' }),
    ).toContainText('Video');
    await dialog.getByRole('button', { name: /^Facebook/ }).click();
    await expect(body).toHaveValue('Samo za Facebook');
    await dialog.getByLabel('Zakazano vrijeme').fill('2030-07-14T12:15');
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
    await dialog.getByRole('button', { name: 'Zakaži (2)' }).click();
    await expect(dialog).toHaveCount(0);
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ),
    ).toMatchObject({
        body: 'Zajednička objava',
        intent: 'schedule',
        scheduledAt: await page.evaluate(() =>
            new Date('2030-07-14T12:15').toISOString(),
        ),
        mediaUrls: media,
        targets: [
            {
                provider: 'tiktok',
                accountId: 1,
                destination: '@gredice',
                postType: 'video',
            },
            {
                provider: 'facebook',
                accountId: 2,
                destination: '12345',
                postType: 'video',
                body: 'Samo za Facebook',
            },
        ],
    });
});

test('plan handoff on a phone navigates a gallery without loading third-party images and edits only remaining channels', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const requests: string[] = [];
    await page.route('https://example.com/**', (route) => {
        requests.push(route.request().url());
        return route.abort();
    });
    await mount(<SocialPublishingStory mode="all" />);
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^Facebook/ }).click();
    await dialog.getByRole('button', { name: 'Dodaj u red (2)' }).click();
    await expect(page.getByRole('alert')).toContainText('TikTok');
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/1.jpg\nhttps://example.com/2.jpg');
    await dialog.getByRole('button', { name: 'Pregled' }).click();
    await expect(dialog.getByRole('article', { name: /TikTok/ })).toContainText(
        'Iz planera',
    );
    await dialog.getByRole('button', { name: 'Sljedeći medij' }).click();
    await expect(dialog.getByRole('article')).toContainText('2 / 2');
    await dialog.getByRole('button', { name: /^Facebook/ }).click();
    await expect(
        dialog.getByRole('article', { name: /Facebook/ }),
    ).toContainText('1 / 2');
    await dialog.getByRole('button', { name: 'Uredi', exact: true }).click();
    await dialog.getByRole('button', { name: /Ukloni kanal TikTok/ }).click();
    await dialog
        .getByRole('button', { name: 'Dodaj u red', exact: true })
        .click();
    await expect(dialog).toHaveCount(0);
    expect(requests).toEqual([]);
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ).targets,
    ).toEqual([
        expect.objectContaining({ provider: 'facebook', postType: 'carousel' }),
    ]);
});

test('a second attempt only sends to the failed channel', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="all" />);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Sadržaj objave').fill('Djelomično');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/1.jpg');
    await dialog.getByRole('button', { name: 'Način slanja' }).click();
    await page.getByRole('menuitem', { name: 'Objavi sada' }).click();
    await dialog.getByRole('button', { name: 'Objavi sada (2)' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Djelomično');
    await expect(dialog.getByRole('button', { name: /^TikTok/ })).toHaveCount(
        0,
    );
    await expect(dialog).toContainText('TikTok · @gredice · Poslano.');
    await expect(dialog.getByLabel('Facebook Page ID')).toBeDisabled();
    await expect(dialog.getByLabel('Sadržaj objave')).toBeEditable();
    await expect(dialog).toContainText(
        'Facebook · 12345 · Provjeri odredište.',
    );
    const first = JSON.parse(
        (await page.locator('html').getAttribute('data-post')) ?? '{}',
    );
    await dialog
        .getByRole('button', { name: 'Objavi sada', exact: true })
        .click();
    await expect(dialog).toHaveCount(0);
    const retry = JSON.parse(
        (await page.locator('html').getAttribute('data-post')) ?? '{}',
    );
    expect(retry.targets).toEqual([first.targets[1]]);
    expect(retry.submissionToken).not.toEqual(first.submissionToken);
});

test('copy carries only the post content, and an uncertain result blocks resending', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="queue" />);
    await page.getByRole('button', { name: 'Kopiraj' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveValue(
        /Kako pripremamo gredice/,
    );
    await expect(dialog.getByLabel('Poveznice na medije')).toHaveValue(
        'https://example.com/vrt.mp4',
    );
    await expect(dialog.getByLabel('Zakazano vrijeme')).toHaveValue('');
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
    await dialog.getByLabel('Sadržaj objave').fill('Nepoznato');
    await dialog.getByRole('button', { name: 'Dodaj u red' }).click();
    await expect(dialog.getByRole('alert')).toContainText(
        'Slanje nije potvrđeno',
    );
    await expect(
        dialog.getByRole('button', { name: 'Dodaj u red' }),
    ).toHaveCount(0);
});

test('pending posts can be rescheduled or canceled with confirmation', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 850 });
    await mount(<SocialPublishingStory mode="queue" />);
    const open = page
        .getByRole('listitem')
        .filter({ hasText: 'Kako pripremamo gredice za zimu?' })
        .getByRole('button', { name: 'Opcije objave' });
    await expect(page.getByRole('menu')).toHaveCount(0);
    await open.click();
    await page.getByRole('menuitem', { name: 'Otkaži objavu' }).click();
    const confirm = page.getByRole('alertdialog');
    await confirm.getByRole('button', { name: 'Odustani' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-schedule');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await open.click();
    await page.getByRole('menuitem', { name: 'Promijeni vrijeme' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Zakazano vrijeme').fill('2031-07-14T12:15');
    await dialog.getByRole('button', { name: 'Spremi' }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-schedule',
        JSON.stringify({
            id: 1,
            scheduledAt: await page.evaluate(() =>
                new Date('2031-07-14T12:15').toISOString(),
            ),
        }),
    );
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await open.click();
    await page.getByRole('menuitem', { name: 'Otkaži objavu' }).click();
    await confirm.getByRole('button', { name: 'Otkaži objavu' }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-schedule',
        JSON.stringify({ id: 1, scheduledAt: null }),
    );
});

test('the picker only offers connected channels and Enter in the visible title never posts', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="multiple" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await expect(page.getByRole('menuitem')).toHaveCount(3);
    await expect(
        page.getByRole('menuitem', {
            name: /Ručno odredište|Poveži novi račun/,
        }),
    ).toHaveCount(0);
    await page
        .getByRole('menuitem', { name: 'Svi povezani kanali (2)' })
        .click();
    await dialog.getByLabel('Sadržaj objave').fill('Berba');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/1.jpg');
    await expect(
        dialog.getByRole('button', { name: 'Dodaj kanal' }),
    ).toHaveCount(0);
    await expect(dialog.getByLabel('Naslov', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('URL', { exact: true })).toBeVisible();
    await dialog.getByLabel('Naslov', { exact: true }).fill('Iz vrta');
    await dialog.getByLabel('Naslov', { exact: true }).press('Enter');
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
    await dialog.getByRole('button', { name: 'Dodaj u red (2)' }).click();
    await expect(dialog).toHaveCount(0);
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ),
    ).toMatchObject({
        body: 'Berba',
        targets: [
            { provider: 'tiktok', postType: 'image' },
            { provider: 'facebook', postType: 'image' },
        ],
    });
});

test('a tall framed preview fits above the delivery controls on desktop and phone', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1466, height: 905 });
    await mount(<SocialPublishingStory mode="buffer" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Instagram/ }).click();
    await dialog.getByLabel('Sadržaj objave').fill('U vrtu '.repeat(60));
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/vrt.jpg');
    await dialog.getByRole('button', { name: '9:16' }).click();
    const preview = dialog.getByRole('article', { name: /Instagram/ });
    async function checkPreview() {
        // Chromium can report a fractional intersection ratio for scaled elements.
        await expect(preview).toBeInViewport({ ratio: 0.9999 });
        const bounds = await preview.boundingBox();
        const footer = await dialog.locator('footer').boundingBox();
        if (!bounds || !footer) throw new Error('Missing preview or footer');
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(footer.y);
        return bounds.width;
    }
    const wide = await checkPreview();
    await page.setViewportSize({ width: 1200, height: 680 });
    expect(await checkPreview()).toBeLessThan(wide);
    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByRole('button', { name: 'Pregled' }).click();
    await checkPreview();
});

test('TikTok and two Buffer Meta channels share one draft while preserving their own destinations', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1240, height: 840 });
    await mount(<SocialPublishingStory mode="buffer" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page
        .getByRole('menuitem', { name: 'Svi povezani kanali (3)' })
        .click();
    await dialog.getByLabel('Sadržaj objave').fill('Prva berba');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/vrt.jpg');
    for (const [index, platform] of ['Instagram', 'Facebook'].entries()) {
        await dialog
            .getByRole('button', { name: new RegExp(`^${platform}`) })
            .click();
        const field = dialog.getByLabel('Kanal u Bufferu');
        await expect(field).toHaveValue(
            `buffer:${String(index + 1).repeat(24)}`,
        );
        await expect(field).not.toBeEditable();
        await expect(
            dialog.getByRole('article', { name: new RegExp(platform) }),
        ).toContainText('Prva berba');
    }
    await dialog.getByRole('button', { name: 'Dodaj u red (3)' }).click();
    await expect(dialog).toHaveCount(0);
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ),
    ).toMatchObject({
        body: 'Prva berba',
        mediaUrls: 'https://example.com/vrt.jpg',
        targets: [
            { provider: 'tiktok', destination: '@gredice' },
            { provider: 'instagram', destination: `buffer:${'1'.repeat(24)}` },
            { provider: 'facebook', destination: `buffer:${'2'.repeat(24)}` },
        ],
    });
});

test('one submission renders separate feed and Story media and reuses them across eligible channels', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1240, height: 840 });
    const src =
        'https://myegtvromcktt2y7.public.blob.vercel-storage.com/social/preview/test.png';
    const original = await sharp({
        create: { width: 900, height: 480, channels: 3, background: '#007700' },
    })
        .png()
        .toBuffer();
    const files: Buffer[] = [];
    // Playwright omits streaming request bodies. Receive the JPEGs locally to inspect their pixels.
    await using receiver = createServer(async (request, response) => {
        response.setHeader('Connection', 'close');
        response.setHeader('Access-Control-Allow-Origin', '*');
        response.setHeader('Access-Control-Allow-Methods', 'PUT, OPTIONS');
        response.setHeader(
            'Access-Control-Allow-Headers',
            request.headers['access-control-request-headers'] ?? '*',
        );
        if (request.method !== 'PUT') {
            response.writeHead(204).end();
            return;
        }
        files.push(await buffer(request));
        response.setHeader('content-type', 'application/json');
        response.end(
            JSON.stringify({
                url: `https://example.com/image${files.length}.jpg`,
                contentType: 'image/jpeg',
            }),
        );
    });
    receiver.listen(0, '127.0.0.1');
    await once(receiver, 'listening');
    const address = receiver.address();
    if (!address || typeof address === 'string')
        throw new Error('Expected local TCP port');
    await page.evaluate(
        (url) => Reflect.set(globalThis, '__testBlobApiUrl', url),
        `http://localhost:${address.port}`,
    );
    await page.route('https://vercel.com/api/blob/**', (route) =>
        route.abort(),
    );
    await page.route(src, (route) =>
        route.fulfill({
            body: original,
            contentType: 'image/png',
            headers: { 'Access-Control-Allow-Origin': '*' },
        }),
    );
    await page.route('**/api/social-publishing/media/upload', (route) =>
        route.fulfill({
            json: { clientToken: 'vercel_blob_client_test_local' },
        }),
    );
    await mount(<SocialPublishingStory mode="buffer" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Svi povezani/ }).click();
    await dialog.getByRole('button', { name: 'Oboje' }).click();
    await expect(dialog.getByText('Samo objava · TikTok')).toBeVisible();
    await dialog.getByLabel('Sadržaj objave').fill('Trajna objava');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog.getByLabel('Poveznice na medije').fill(src);
    await dialog.getByRole('button', { name: '4:5' }).click();
    await dialog.getByRole('button', { name: /Uredi Story/ }).click();
    await expect(dialog.getByLabel('Sadržaj Storyja')).toHaveValue('');
    await dialog.getByLabel('Sadržaj Storyja').fill('Danas u vrtu');
    await dialog.getByRole('button', { name: '9:16' }).click();
    const story = dialog.getByRole('article', {
        name: 'Pregled Storyja – Instagram',
    });
    await expect(story.getByLabel('Danas u vrtu')).toBeVisible();
    await dialog.getByRole('button', { name: /Uredi objavu/ }).click();
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveValue(
        'Trajna objava',
    );
    await expect(dialog.getByRole('button', { name: '4:5' })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await dialog.getByRole('button', { name: 'Dodaj u red (5)' }).click();
    await expect(dialog).toHaveCount(0);
    expect(files.length).toBe(2);
    const rendered = await Promise.all(
        files.map(async (file) => {
            const image = sharp(file);
            const { width, height } = await image.metadata();
            // Pure green input. Only the Story with white text has bright red-channel pixels.
            const { channels } = await image.stats();
            return [width, height, channels[0].max > 200];
        }),
    );
    expect(rendered).toEqual([
        [1080, 1350, false],
        [1080, 1920, true],
    ]);
    const data = JSON.parse(
        (await page.locator('html').getAttribute('data-post')) ?? '{}',
    );
    expect(data).toMatchObject({
        body: 'Trajna objava',
        targets: [
            {
                provider: 'tiktok',
                postType: 'image',
                mediaUrls: 'https://example.com/image1.jpg',
            },
            {
                provider: 'instagram',
                postType: 'image',
                mediaUrls: 'https://example.com/image1.jpg',
            },
            {
                provider: 'instagram',
                postType: 'story',
                mediaUrls: 'https://example.com/image2.jpg',
                body: 'Danas u vrtu',
            },
            {
                provider: 'facebook',
                postType: 'image',
                mediaUrls: 'https://example.com/image1.jpg',
            },
            {
                provider: 'facebook',
                postType: 'story',
                mediaUrls: 'https://example.com/image2.jpg',
                body: 'Danas u vrtu',
            },
        ],
    });
});

test('a failed Story can be retried without resending the feed post on the same account', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="buffer" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Instagram/ }).click();
    await dialog.getByRole('button', { name: 'Oboje' }).click();
    await dialog.getByLabel('Sadržaj objave').fill('Objava i Story');
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/vrt.jpg');
    await dialog.getByRole('button', { name: /Uredi Story/ }).click();
    await dialog
        .getByRole('checkbox', { name: 'Koristi medije objave' })
        .uncheck();
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/story.mp4');
    await dialog.getByRole('button', { name: 'Dodaj u red (2)' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Djelomično');
    await expect(
        dialog.getByRole('button', { name: 'Objava', exact: true }),
    ).toBeDisabled();
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveCount(0);
    await dialog
        .getByRole('button', { name: 'Dodaj u red', exact: true })
        .click();
    await expect(dialog).toHaveCount(0);
    const data = JSON.parse(
        (await page.locator('html').getAttribute('data-post')) ?? '{}',
    );
    expect(data.targets).toEqual([
        expect.objectContaining({
            accountId: 2,
            postType: 'story',
            mediaUrls: 'https://example.com/story.mp4',
        }),
    ]);
});

test('Story mode skips unsupported destinations and blocks editing untrusted URLs before sending', async ({
    mount,
    page,
}) => {
    const external: string[] = [];
    await page.route('https://example.com/**', (r) => {
        external.push(r.request().url());
        return r.abort();
    });
    await mount(<SocialPublishingStory mode="buffer" />);
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Odaberi kanale' }).click();
    await page.getByRole('menuitem', { name: /Svi povezani/ }).click();
    await dialog.getByRole('button', { name: 'Story', exact: true }).click();
    await expect(dialog.getByText('Bez Storyja · TikTok')).toBeVisible();
    await dialog.getByRole('button', { name: 'Poveznice' }).click();
    await dialog
        .getByLabel('Poveznice na medije')
        .fill('https://example.com/1.jpg');
    await dialog.getByLabel('Sadržaj Storyja').fill('Luk');
    await dialog.getByRole('button', { name: 'Dodaj u red (2)' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Dodaj medije');
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
    expect(external).toEqual([]);
    await dialog.getByLabel('Sadržaj Storyja').fill('');
    await dialog.getByRole('button', { name: 'Dodaj u red (2)' }).click();
    await expect(dialog).toHaveCount(0);
    expect(
        JSON.parse(
            (await page.locator('html').getAttribute('data-post')) ?? '{}',
        ).targets,
    ).toMatchObject([
        { provider: 'instagram', postType: 'story' },
        { provider: 'facebook', postType: 'story' },
    ]);
});
