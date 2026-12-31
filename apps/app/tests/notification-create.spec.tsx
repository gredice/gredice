import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { NotificationCreateModal } from '../components/notifications/NotificationCreateModal';

test.use({ timezoneId: 'Europe/Zagreb' });

const modal = (
    <NotificationCreateModal
        accountId="account-test"
        accounts={[{ id: 'account-test', label: 'Testni račun' }]}
    />
);

async function writeNotification(page: Page) {
    await page.getByRole('button', { name: 'Nova obavijest' }).click();
    await page.getByLabel('Naslov').fill('Sezona');
    await page.getByLabel('Sadržaj').fill('Sadimo rajčice');
    await page.getByLabel('Datum obavijesti').fill('2026-12-28T08:00');
}

test('a notification is sent once, at the typed Zagreb time', async ({
    mount,
    page,
}) => {
    await mount(modal);
    await writeNotification(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nova obavijest' }).click();
    await expect(page.getByLabel('Datum obavijesti')).toHaveValue(
        '2026-12-28T08:00',
    );

    await page.getByRole('button', { name: 'Pošalji' }).dblclick();
    await expect(page.getByRole('button', { name: 'Slanje…' })).toBeDisabled();
    await expect(page.getByText('Obavijest uspješno poslana!')).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.dataset.sentTimes),
    ).toBe('["2026-12-28T07:00:00.000Z"]');
});

test('a refused time is explained in the dialog', async ({ mount, page }) => {
    await page.evaluate(() => {
        document.documentElement.dataset.refusedTime =
            'Datum obavijesti: vrijeme nije ispravno.';
    });
    await mount(modal);
    await writeNotification(page);
    await page.getByRole('button', { name: 'Pošalji' }).click();

    await expect(page.getByRole('alert')).toHaveText(
        'Datum obavijesti: vrijeme nije ispravno.',
    );
    await expect(page.getByLabel('Naslov')).toHaveValue('Sezona');
    await expect(page.getByLabel('Datum obavijesti')).toHaveValue(
        '2026-12-28T08:00',
    );
});
