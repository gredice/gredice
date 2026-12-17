import type { EmailMessageSummary } from '@gredice/storage';
import { expect, test } from '@playwright/experimental-ct-react';
import { EmailDraftProvider } from '../app/admin/communication/EmailDraftProvider';
import { EmailFilters } from '../app/admin/communication/emails/EmailFilters';
import { EmailHistory } from '../app/admin/communication/emails/EmailHistory';
import { EmailReader } from '../app/admin/communication/emails/EmailReader';
import { EmailRows } from '../app/admin/communication/emails/EmailRows';
import { EmailWorkspace } from '../app/admin/communication/emails/EmailWorkspace';
import {
    type EmailBatch,
    emailRow,
} from '../app/admin/communication/emails/emailBatch';
import { EmailComposer } from '../app/admin/communication/inbox/EmailComposer';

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

function history(
    selectedId?: number,
    loadOlder?: (cursor: number) => Promise<EmailBatch | null>,
) {
    const initial = loadOlder
        ? Array.from({ length: 50 }, (_, i) => ({
              ...emailRow(messages[0]),
              id: 50 - i,
          }))
        : messages.map(emailRow);
    return (
        <EmailDraftProvider>
            <div className="space-y-4 p-3">
                <EmailFilters
                    term="vrt & berba"
                    query={query}
                    searchAction={async () => {}}
                />
                <EmailWorkspace
                    composer={
                        <EmailComposer
                            from="admin@example.org"
                            recentRecipients={contacts}
                        />
                    }
                >
                    <EmailHistory
                        query={query}
                        expired={false}
                        initial={{
                            messages: initial,
                            hasMore: Boolean(loadOlder),
                        }}
                        loadOlder={loadOlder ?? (async () => null)}
                        selectedId={selectedId}
                    >
                        <EmailReader
                            query={query}
                            email={{
                                ...messages[0],
                                recipients: {
                                    ...messages[0].recipients,
                                    cc: [{ address: 'cc@example.org' }],
                                    bcc: [{ address: 'hidden@example.org' }],
                                },
                                attachments: [
                                    {
                                        name: 'private.pdf',
                                        contentType: 'application/pdf',
                                        size: 128,
                                    },
                                ],
                                htmlBody: null,
                                textBody:
                                    'Pozdrav,\n\nhvala na javljanju!\n\nDostavu možemo prebaciti na petak. Odgovara li vam termin od 10 do 12 sati?\n\nLijep pozdrav,\nTim Gredice',
                            }}
                        />
                    </EmailHistory>
                </EmailWorkspace>
            </div>
        </EmailDraftProvider>
    );
}

test('draft, files and hidden recipients survive browsing sent mail and a lost response', async ({
    mount,
    page,
}) => {
    await mount(history());
    await page.getByTitle('Novi email').click();
    const editor = page.locator('[contenteditable=true]');
    await page.getByTitle('Prečaci za pisanje').click();
    await page.getByRole('button', { name: contacts[0] }).click();
    await page
        .locator('input[name=to]')
        .fill('ivo@example.org; teo@example.org');
    await page.getByRole('button', { name: 'Cc', exact: true }).click();
    await page.getByLabel('Cc', { exact: true }).fill('copy@example.org');
    await page.getByRole('button', { name: 'Bcc', exact: true }).click();
    await page.getByLabel('Bcc', { exact: true }).fill('private@example.org');
    await page.getByLabel('Naslov').fill('Termin dostave');
    await page.getByTitle('Prečaci za pisanje').click();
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
        page.getByRole('dialog', { name: 'Novi email' }),
    ).toBeVisible();
    await expect(page.getByLabel('Naslov')).toHaveValue('Termin dostave');
    const composer = page.getByRole('dialog', { name: 'Novi email' });
    const compact = await composer.boundingBox();
    await page.getByTitle('Proširi na cijelu stranicu').click();
    const expanded = await composer.boundingBox();
    expect(expanded?.width).toBeGreaterThan(compact?.width ?? 0);
    expect(expanded?.y).toBeGreaterThan(0);
    await expect(page.getByTitle('Filtri')).toBeVisible();
    await page.getByTitle('Sažmi prozor').click();
    await page.getByTitle('Minimiziraj').click();
    await expect(composer).toBeHidden();
    await expect(page.getByTitle('Odgovori')).toBeDisabled();
    await expect(page.getByRole('article')).toBeVisible();
    await page.getByRole('button', { name: 'Termin dostave' }).click();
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
    await mount(history());
    await page.getByTitle('Novi email').click();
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
    await page.getByTitle('Minimiziraj').click();
    await page.getByRole('button', { name: 'Naslov', exact: true }).click();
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
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByTitle('Novi email').click();
    await expect(page.getByLabel('Naslov')).toHaveValue('');
    await expect(page.locator('html')).not.toHaveAttribute('data-submits');
});

test('history preserves filters across the list and details and adapts to narrow screens', async ({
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
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await page.locator('summary').click();
    await expect(
        page.getByRole('link', { name: 'Detalji slanja' }),
    ).toHaveAttribute(
        'href',
        '/admin/communication/emails/1?page=2&search=26803578-9139-478b-b735-2370944654c0&view=manual',
    );
    await expect(page.getByTitle('Sljedeća stranica')).toHaveCount(0);
    await page.getByTitle('Filtri').click();
    await expect(page.getByRole('checkbox', { name: 'Ručne' })).toBeChecked();
    await page.getByRole('checkbox', { name: 'S prilozima' }).check();
    await expect(page.getByRole('link', { name: 'Primijeni' })).toHaveAttribute(
        'href',
        '/admin/communication/emails?search=26803578-9139-478b-b735-2370944654c0&view=manual%2Cattachments',
    );
    await page.keyboard.press('Escape');
    await page.getByTitle('Pretraži emailove').click();
    await expect(page.getByRole('searchbox')).toHaveValue('vrt & berba');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('article')).toBeVisible();
    await page.getByTitle('Zatvori pregled').click();
    await expect(page.getByRole('article')).toHaveCount(0);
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
    await page.getByTitle('Novi email').click();
    await page.getByTitle('Prečaci za pisanje').click();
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

test('repeated email links include the day and distinguish messages sent in the same minute', async ({
    mount,
    page,
}) => {
    const row = emailRow(messages[0]);
    const rows = [
        row,
        { ...row, id: 2 },
        emailRow({
            ...messages[0],
            id: 3,
            createdAt: new Date('2026-12-09T08:30:00Z'),
        }),
    ];
    await mount(<EmailRows messages={rows} query={query} onOpen={() => {}} />);
    for (const message of rows) {
        const name = `Poslano ${message.name} ${message.subject} ${message.time} – ${message.day} · Email #${message.id}`;
        await expect(
            page.getByRole('link', { name, exact: true }),
        ).toHaveAttribute('href', new RegExp(`message=${message.id}$`));
    }
});

test('scrolling fetches the next batch once and preserves single-line message links', async ({
    mount,
    page,
}) => {
    const seen: number[] = [];
    await mount(
        history(undefined, async (cursor) => {
            seen.push(cursor);
            return {
                messages: [{ ...emailRow(messages[1]), id: 301 }],
                hasMore: false,
            };
        }),
    );
    const list = page.getByRole('region', { name: 'Popis emailova' });
    const first = list.getByRole('link').first();
    await expect(first).toBeVisible();
    expect((await first.boundingBox())?.height).toBeLessThanOrEqual(44);
    expect(seen).toEqual([]);
    await list.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
    });
    await expect(
        list.getByRole('link', { name: /Berba rajčica/ }),
    ).toHaveAttribute('href', /message=301$/);
    expect(seen).toEqual([1]);
    await expect(list.getByRole('heading')).toHaveCount(1);
});

test('reply and forward keep recipient headers and attachments out of quoted text', async ({
    mount,
    page,
}) => {
    await mount(history());
    await page.getByTitle('Odgovori').click();
    await expect(page.getByLabel('Naslov')).toHaveValue(
        'Re: Promjena termina dostave',
    );
    await expect(page.getByTitle('Ukloni ana@example.org')).toBeVisible();
    await page.getByTitle('Izvorna poruka uključena u slanje').click();
    await expect(page.locator('blockquote')).toContainText('Dostavu možemo');
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByTitle('Odbaci skicu').click();
    await page.getByTitle('Proslijedi').click();
    await expect(page.getByLabel('Naslov')).toHaveValue(
        'Fwd: Promjena termina dostave',
    );
    await expect(page.locator('[name=to]')).toHaveValue('');
    await expect(page.getByTitle('Ukloni ana@example.org')).toHaveCount(0);
    await page.getByTitle('Pregled', { exact: true }).click();
    const preview = page
        .getByTitle('Pregled emaila')
        .contentFrame()
        .locator('p');
    await expect(preview).toContainText('Dostavu možemo');
    await expect(preview).not.toContainText(
        /ana@example.org|hidden@example.org|cc@example.org|private.pdf/,
    );
    await expect(preview).toContainText('Tim Gredice');
    await page.getByTitle('Uredi', { exact: true }).click();
    await page.getByTitle('Potpis', { exact: true }).click();
    await page.getByTitle('Izvorna poruka uključena u slanje').click();
    await page.getByRole('button', { name: 'Ukloni izvornu poruku' }).click();
    await page.locator('[contenteditable=true]').fill('Nova poruka');
    await page.getByTitle('Pregled', { exact: true }).click();
    await expect(preview).toHaveText('Nova poruka');
});
