import { expect, test } from '@playwright/experimental-ct-react';
import type { ComponentProps } from 'react';
import { EmailReader } from '../app/admin/communication/emails/EmailReader';

const email = {
    id: 7,
    subject: 'Promjena termina dostave',
    status: 'sent',
    createdAt: new Date('2026-11-18T08:00:00Z'),
    sentAt: new Date('2026-11-18T08:01:00Z'),
    fromAddress: 'admin@example.com',
    recipients: {
        to: [
            { address: 'ana@example.com', displayName: 'Ana' },
            { address: 'ivo@example.com' },
        ],
        cc: [{ address: 'petra@example.com' }],
        bcc: [{ address: 'toni@example.com' }],
    },
    attachments: [
        { name: 'dostava.pdf', size: 2048, contentType: 'application/pdf' },
    ],
    htmlBody: `<!doctype html><html>
        <head><title>Skriveni naslov</title></head>
        <body>
            <div data-skip-in-text="true">Skriveni sažetak</div>
            <p style="font-weight:bold;background-image:url(https://tracker.invalid/image)">Novi termin<br>Petak</p>
            <a href="https://tracker.invalid/link">Pojedinosti</a>
            <img src="https://tracker.invalid/pixel">
            <form><button>Potvrdi</button></form>
            <script>window.parent.postMessage('test', '*')</script>
        </body></html>`,
    textBody: 'Dostava u petak.\nLijep pozdrav!',
} satisfies ComponentProps<typeof EmailReader>['email'];

test('message preview isolates static HTML, reveals recipients and can switch to plain text', async ({
    mount,
    page,
}) => {
    const reader = await mount(<EmailReader email={email} />);
    await expect(reader.getByRole('heading', { level: 2 })).toHaveText(
        email.subject,
    );
    const headers = reader.locator('summary');
    await expect(headers.getByTitle(email.sentAt.toISOString())).toBeVisible();
    await expect(headers).toContainText('Ana');
    await expect(reader.getByText('toni@example.com')).toBeHidden();
    await headers.click();
    await expect(reader.getByText('Poslano', { exact: true })).toBeVisible();
    await expect(reader).toContainText('Ana <ana@example.com>');
    await expect(reader.getByText(/ivo@example.com/)).toBeVisible();
    await expect(reader).toContainText('petra@example.com');
    await expect(reader).toContainText('toni@example.com');
    const attachments = reader.getByRole('list', { name: 'Prilozi' });
    await expect(attachments).toContainText('dostava.pdf');
    await expect(attachments).toContainText('2 KB');

    const frame = page.getByTitle('Pregled emaila');
    await expect(frame).toHaveAttribute('sandbox', '');
    await expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect(frame).not.toHaveAttribute(
        'srcdoc',
        /tracker\.invalid|Skriveni/,
    );
    const preview = frame.contentFrame();
    await expect(preview.locator('p')).toHaveText('Novi termin\nPetak', {
        useInnerText: true,
    });
    await expect(
        preview.locator('a[href], img, form, button, script'),
    ).toHaveCount(0);
    await reader.getByRole('checkbox', { name: 'Običan tekst' }).click();
    await expect(
        reader.getByText('Dostava u petak.', { exact: false }),
    ).toBeVisible();
    await expect(frame).toBeHidden();
});

test('long addresses and files wrap, and text-only and empty deliveries have clear fallback states', async ({
    mount,
    page,
}) => {
    const textOnly = {
        ...email,
        sentAt: null,
        subject: 'D'.repeat(100),
        fromAddress: `${'a'.repeat(60)}@example.com`,
        recipients: { to: [{ address: `${'b'.repeat(60)}@example.com` }] },
        attachments: [
            {
                name: `${'c'.repeat(90)}.pdf`,
                contentType: 'application/pdf',
                size: 1024,
            },
        ],
        htmlBody: null,
    };
    const reader = await mount(
        <EmailReader email={{ ...textOnly, status: 'failed' }} />,
    );
    await expect(
        reader.locator('summary').getByText('Neuspješno'),
    ).toBeVisible();
    await expect(
        reader.locator('summary').getByTitle(email.createdAt.toISOString()),
    ).toBeVisible();
    await expect(reader).toContainText(email.textBody);
    await expect(reader.getByRole('tablist')).toHaveCount(0);
    await expect(reader.locator('iframe')).toHaveCount(0);

    for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await expect
            .poll(() =>
                page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBeLessThanOrEqual(width);
    }
    await reader.update(
        <EmailReader
            email={{
                ...textOnly,
                id: 8,
                status: 'queued',
                textBody: null,
                attachments: [],
            }}
        />,
    );
    await expect(reader.getByText('Poruka nema sadržaja.')).toBeVisible();
    await expect(reader.getByRole('list', { name: 'Prilozi' })).toHaveCount(0);
});
