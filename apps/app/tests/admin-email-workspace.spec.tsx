import type { EmailMessageSummary } from '@gredice/storage';
import { expect, test } from '@playwright/experimental-ct-react';
import { EmailDraftProvider } from '../app/admin/communication/EmailDraftProvider';
import { EmailNavigation } from '../app/admin/communication/EmailNavigation';
import { EmailHistory } from '../app/admin/communication/emails/EmailHistory';
import { EmailReader } from '../app/admin/communication/emails/EmailReader';
import { EmailSendForm } from '../app/admin/communication/inbox/EmailSendForm';

const contacts = [
    'ana@example.org',
    'marko@example.org',
    'petra@example.org',
    'luka@example.org',
];
const messages = contacts.map(
    (address, i) =>
        ({
            id: i + 1,
            fromAddress: 'admin@example.org',
            recipients: { to: [{ address }] },
            subject: [
                'Promjena termina dostave',
                'Berba rajčica',
                'Dokumenti za narudžbu',
                'Pitanje o pretplati',
            ][i],
            templateName: 'admin-markdown',
            messageType: 'admin-manual',
            providerStatus: null,
            status: i === 1 ? 'failed' : 'sent',
            attachmentCount: i === 2 ? 2 : 0,
            createdAt: new Date('2026-12-10T08:30:00Z'),
            sentAt: i === 1 ? null : new Date('2026-12-10T08:30:00Z'),
        }) satisfies EmailMessageSummary,
);
const query = {
    status: '',
    page: 2,
    search: '26803578-9139-478b-b735-2370944654c0',
    view: 'manual',
} as const;

function compose() {
    return (
        <EmailDraftProvider>
            <div className="space-y-4 p-3">
                <EmailNavigation current="CommunicationInbox" />
                <EmailSendForm
                    from="admin@example.org"
                    recentRecipients={contacts}
                />
            </div>
        </EmailDraftProvider>
    );
}

function history(selectedId?: number) {
    return (
        <EmailDraftProvider>
            <div className="space-y-4 p-3">
                <EmailNavigation current="CommunicationEmails" query={query} />
                <EmailHistory
                    query={query}
                    term="vrt & berba"
                    searchAction={async () => {}}
                    messages={messages}
                    hasMore
                    selectedId={selectedId}
                >
                    <EmailReader
                        email={{
                            ...messages[0],
                            attachments: [],
                            htmlBody: null,
                            textBody:
                                'Pozdrav,\n\nhvala na javljanju!\n\nDostavu možemo prebaciti na petak. Odgovara li vam termin od 10 do 12 sati?\n\nLijep pozdrav,\nTim Gredice',
                        }}
                    />
                </EmailHistory>
            </div>
        </EmailDraftProvider>
    );
}

test('draft, files and hidden recipients survive browsing sent mail and a lost response', async ({
    mount,
    page,
}) => {
    const mounted = await mount(compose());
    const editor = page.locator('[contenteditable=true]');
    await page.getByRole('button', { name: contacts[0] }).click();
    await page
        .locator('input[name=to]')
        .fill('ivo@example.org; teo@example.org');
    await page.getByRole('button', { name: 'Cc', exact: true }).click();
    await page.getByLabel('Cc', { exact: true }).fill('copy@example.org');
    await page.getByRole('button', { name: 'Bcc', exact: true }).click();
    await page.getByLabel('Bcc', { exact: true }).fill('private@example.org');
    await page.getByLabel('Naslov').fill('Termin dostave');
    await page.getByRole('button', { name: /Pozdrav Pozdrav/ }).click();
    await expect(editor).toContainText('hvala na javljanju');
    await page.locator('input[type=file]').setInputFiles({
        name: 'termin.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Petak'),
    });
    await page.getByRole('button', { name: 'Pregled', exact: true }).click();
    await expect(
        page.getByTitle('Pregled emaila').contentFrame().locator('p'),
    ).toContainText('hvala na javljanju');
    await expect(page.getByLabel('Naslov')).toBeDisabled();
    await expect(page.locator('html')).not.toHaveAttribute('data-submits');
    await page.getByRole('button', { name: 'Uredi', exact: true }).click();
    await expect(
        page.getByRole('heading', { name: 'Novi email' }),
    ).toBeVisible();
    await expect(page.getByLabel('Naslov')).toHaveValue('Termin dostave');
    await mounted.update(history());
    await expect(
        page.getByRole('link', { name: 'Nastavi skicu' }),
    ).toHaveAttribute(
        'href',
        '/admin/communication/inbox?page=2&search=26803578-9139-478b-b735-2370944654c0&view=manual',
    );
    await mounted.update(compose());
    await expect(page.getByLabel('Naslov')).toHaveValue('Termin dostave');
    await expect(editor).toContainText('hvala na javljanju');
    await expect(page.getByText('termin.txt')).toBeVisible();
    await expect(page.getByText('private@example.org')).toBeVisible();
    await page.evaluate(() => {
        document.documentElement.dataset.loseResponse = 'true';
    });
    await editor.press('Control+Enter');
    await expect(page.getByRole('alert')).toContainText(
        'Slanje nije potvrđeno',
    );
    await expect(page.locator('html')).toHaveAttribute('data-submits', '1');
    const data = await page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.submitted ?? '{}'),
    );
    expect(data).toMatchObject({
        to: 'ana@example.org,ivo@example.org,teo@example.org,',
        cc: 'copy@example.org,',
        bcc: 'private@example.org,',
        subject: 'Termin dostave',
        attachments: ['termin.txt'],
    });
    await expect(page.getByText('termin.txt')).toBeVisible();
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('button', { name: 'Pošalji', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-submits', '1');
    await page.evaluate(() => {
        delete document.documentElement.dataset.loseResponse;
    });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Pošalji', exact: true }).click();
    await expect(
        page.getByRole('link', { name: 'Pogledaj poslano' }),
    ).toHaveAttribute('href', '/admin/communication/emails/42');
    await expect(page.getByText('termin.txt')).toHaveCount(0);
    await expect(page.getByLabel('Naslov')).toHaveValue('');
    await expect(editor).toHaveText('');
    await editor.press('Control+z');
    await expect(editor).toHaveText('');
});

test('rejects duplicate recipients and invalid files, protects against implicit send, confirms discard', async ({
    page,
    mount,
}) => {
    const mounted = await mount(compose());
    await page
        .locator('input[name=to]')
        .fill('iva@example.org; IVA@example.org');
    await page.getByLabel('Naslov').fill('Naslov');
    await page.getByLabel('Naslov').press('Enter');
    await page.locator('[contenteditable=true]').fill('Molim potvrdu.');
    await expect(page.locator('html')).not.toHaveAttribute('data-submits');
    const send = page.getByRole('button', { name: 'Pošalji', exact: true });
    await send.click();
    await expect(page.getByRole('alert')).toContainText('ponovljenu');
    await page.getByTitle('Ukloni IVA@example.org', { exact: true }).click();
    await page.locator('input[type=file]').setInputFiles([
        { name: 'ok.txt', mimeType: 'text/plain', buffer: Buffer.from('test') },
        { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
    ]);
    await expect(page.getByRole('alert')).toContainText('prazan');
    await expect(page.getByText('ok.txt')).toHaveCount(0);
    await mounted.update(history());
    await mounted.update(compose());
    await expect(send).toBeDisabled();
    await page
        .getByRole('button', { name: 'Nastavi bez novih priloga' })
        .click();
    await expect(send).toBeEnabled();
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByTitle('Odbaci skicu').click();
    await expect(page.getByLabel('Naslov')).toHaveValue('Naslov');
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByTitle('Odbaci skicu').click();
    await expect(page.getByLabel('Naslov')).toHaveValue('');
    await expect(page.locator('html')).not.toHaveAttribute('data-submits');
});

test('history preserves filters across list, detail and pages and adapts to narrow screens', async ({
    page,
    mount,
}) => {
    const mounted = await mount(history());
    const list = page.getByRole('region', { name: 'Popis emailova' });
    await expect(
        list.getByRole('link', { name: /Berba rajčica/ }),
    ).toHaveAttribute(
        'href',
        '/admin/communication/emails?page=2&search=26803578-9139-478b-b735-2370944654c0&view=manual&message=2',
    );
    await expect(
        page.getByRole('link', { name: 'Detalji slanja' }),
    ).toHaveAttribute(
        'href',
        '/admin/communication/emails/1?page=2&search=26803578-9139-478b-b735-2370944654c0&view=manual',
    );
    await expect(page.getByTitle('Sljedeća stranica')).toHaveAttribute(
        'href',
        '/admin/communication/emails?page=3&search=26803578-9139-478b-b735-2370944654c0&view=manual',
    );
    await expect(page.getByRole('link', { name: 'Neuspjele' })).toHaveAttribute(
        'href',
        '/admin/communication/emails?search=26803578-9139-478b-b735-2370944654c0&view=issues',
    );
    await expect(page.getByRole('searchbox')).toHaveValue('vrt & berba');
    await expect(page.getByRole('article')).toBeVisible();
    for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 840 });
        await expect
            .poll(() =>
                page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBeLessThanOrEqual(width);
    }
    await expect(page.getByRole('article')).toHaveCount(0);
    await mounted.update(history(1));
    await expect(page.getByRole('article')).toBeVisible();
    await expect(list).toHaveCount(0);
    await expect(page.getByTitle('Natrag na popis')).toHaveAttribute(
        'href',
        '/admin/communication/emails?page=2&search=26803578-9139-478b-b735-2370944654c0&view=manual',
    );
    await mounted.update(compose());
    await page.getByRole('button', { name: contacts[0] }).click();
    await page.getByLabel('Naslov').fill('Promjena termina dostave');
    await page
        .locator('[contenteditable=true]')
        .fill(
            'Pozdrav,\n\nhvala na javljanju!\n\nDostavu možemo prebaciti na petak. Odgovara li vam termin od 10 do 12 sati?',
        );
    for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        await expect
            .poll(() =>
                page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBeLessThanOrEqual(width);
    }
});
