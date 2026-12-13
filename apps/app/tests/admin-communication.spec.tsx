import { expect, test } from '@playwright/experimental-ct-react';
import { EmailDraftProvider } from '../app/admin/communication/EmailDraftProvider';
import { EmailNavigation } from '../app/admin/communication/EmailNavigation';
import { EmailSendForm } from '../app/admin/communication/inbox/EmailSendForm';
import { NotificationComposerClient } from '../app/admin/communication/notifications/NotificationComposerClient';
import { DeliveryGroupReviewProvider } from '../app/admin/delivery/requests/DeliveryGroupReviewProvider';
import { DeliveryRequestGroupStatusAction } from '../app/admin/delivery/requests/DeliveryRequestGroupStatusAction';
import { AdminBreadcrumbLevelSelector } from '../components/admin/navigation/AdminBreadcrumbLevelSelector';

test('group review puts fulfillment first, explains skips and retries only a failed request', async ({
    mount,
    page,
}) => {
    const requests = ['pending', 'cancelled', 'ready'].map((state, index) => ({
        id: state,
        state,
        operationId: index + 1,
        mode: undefined,
        slot: undefined,
    }));
    await mount(
        <DeliveryGroupReviewProvider>
            <DeliveryRequestGroupStatusAction
                title="Preuzimanje"
                requests={requests}
            />
        </DeliveryGroupReviewProvider>,
    );
    await page.getByRole('button', { name: 'Pregled promjena' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('listitem').first()).toContainText('Ispunjen');
    await expect(modal).toContainText('Preskočeno');
    await expect(page.locator('html')).not.toHaveAttribute('data-reviewed-ids');
    await page.evaluate(() => {
        document.documentElement.dataset.loseResponse = 'true';
    });
    await modal.getByRole('button', { name: 'Potvrdi promjene (2)' }).click();
    await expect(
        modal.getByRole('button', { name: 'Ponovi neuspjele' }),
    ).toHaveCount(0);
    await modal.getByRole('button', { name: 'Provjeri status' }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-review-mode',
        'reconcile',
    );
    await expect(modal).toContainText('1 od 2');
    await modal.getByRole('button', { name: 'Ponovi neuspjele' }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-reviewed-ids',
        'pending',
    );
    await expect(modal).toContainText('2 od 2');
    await expect(
        modal.getByRole('button', { name: 'Ponovi neuspjele' }),
    ).toHaveCount(0);
});

test('preview, self-test and review use the same draft before scheduling and cancellation', async ({
    mount,
    page,
}) => {
    await mount(<NotificationComposerClient />);
    const preview = page.getByText('Prikaz obavijesti');
    const form = page.locator('form');
    const desktopFields = await form.boundingBox();
    const desktopPreview = await preview.boundingBox();
    expect(desktopPreview?.x).toBeGreaterThan(
        (desktopFields?.x ?? 0) + (desktopFields?.width ?? 0),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileFields = await form.boundingBox();
    const mobilePreview = await preview.boundingBox();
    expect(mobilePreview?.y).toBeGreaterThan(
        (mobileFields?.y ?? 0) + (mobileFields?.height ?? 0),
    );
    await page.getByLabel('Naziv kampanje').fill('Testna kampanja');
    await page.getByLabel('Naslov').fill('Sezona');
    await page.getByLabel('Poruka').fill('Sadimo rajčice');
    await page.getByRole('checkbox', { name: 'Email' }).click();
    await page.getByLabel('Vrijeme slanja').fill('2099-12-10T12:30');
    for (const name of ['Push', 'Email', 'Sažetak', 'U aplikaciji']) {
        await page.getByRole('tab', { name, exact: true }).click();
        await expect(page.getByRole('tabpanel', { name })).toContainText(
            'Sadimo rajčice',
        );
    }
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(390);
    await page.getByRole('button', { name: /Pošalji test/ }).click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-notification-test',
        'Sadimo rajčice',
    );
    await page.getByRole('button', { name: 'Spremi i pregledaj' }).click();
    await expect(
        page.getByText('20 primatelja', { exact: false }),
    ).toBeVisible();
    await expect(page.getByText('U aplikaciji, Email')).toBeVisible();
    await expect(page.getByText(/2099.*12:30/)).toBeVisible();
    await page.getByRole('button', { name: 'Uredi skicu' }).click();
    await page.getByLabel('Naslov').fill('Nova sezona');
    await expect(
        page.getByRole('button', { name: 'Zakaži slanje' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Spremi i pregledaj' }).click();
    await expect(page.getByRole('tabpanel')).toContainText('Nova sezona');
    await page.getByRole('button', { name: 'Zakaži slanje' }).click();
    await expect(page.getByRole('status')).toContainText('Zakazano');
    await expect(page.locator('html')).toHaveAttribute('data-queued', '1');
    await page.getByRole('button', { name: 'Otkaži slanje' }).click();
    await expect(page.getByRole('status')).toContainText('Otkazano');
    await expect(
        page.getByRole('button', { name: 'Otkaži slanje' }),
    ).toHaveCount(0);
});

test('leaving an unsent email warns about attachments and text, a successful send clears the draft', async ({
    mount,
    page,
}) => {
    await mount(
        <EmailDraftProvider>
            <EmailNavigation current="CommunicationInbox" />
            <a href="/admin">Početna</a>
            <EmailSendForm from="admin@example.com" />
        </EmailDraftProvider>,
    );
    const sent = page.getByRole('link', { name: 'Poslani emailovi' });
    await expect(sent).toHaveAttribute('href', '/admin/communication/emails');
    await expect(
        page.getByRole('link', { name: 'Novi email' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.locator('input[type=file]').setInputFiles({
        name: 'prilog.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('test'),
    });
    let warnings = 0;
    page.on('dialog', async (dialog) => {
        warnings++;
        await dialog.dismiss();
    });
    await page.getByRole('link', { name: 'Početna' }).click();
    expect(warnings).toBe(1);
    await page.getByTitle('Ukloni prilog').click();
    await page.getByLabel('Naslov').fill('Poruka');
    await page.getByRole('link', { name: 'Početna' }).click();
    expect(warnings).toBe(2);
    await page.locator('input[name=to]').fill('user@example.com');
    await page.locator('[contenteditable=true]').fill('Poruka za primatelja');
    await page.getByRole('button', { name: 'Pošalji', exact: true }).click();
    await expect(
        page.getByRole('link', { name: 'Pogledaj poslano' }),
    ).toBeVisible();
    await expect(page.getByLabel('Naslov')).toHaveValue('');
});

test('email switch and breadcrumb use the same labels and keep the delivery selection', async ({
    mount,
}) => {
    const href = '/admin/communication/emails?status=failed&page=2';
    const component = await mount(
        <div>
            <AdminBreadcrumbLevelSelector currentHref={href} />
            <EmailNavigation
                current="CommunicationEmails"
                query={{ status: 'failed', page: 2, search: '', view: '' }}
            />
        </div>,
    );
    const sent = component.getByRole('link', { name: 'Poslani emailovi' });
    await expect(sent).toHaveCount(2);
    await expect(sent.first()).toHaveAttribute('href', href);
    await expect(sent.last()).toHaveAttribute('href', href);
    await expect(
        component.getByRole('link', { name: 'Novi email' }),
    ).toHaveAttribute(
        'href',
        '/admin/communication/inbox?status=failed&page=2',
    );
});
