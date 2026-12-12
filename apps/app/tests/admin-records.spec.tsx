import { expect, test } from '@playwright/experimental-ct-react';
import { AdminFiltersHarness } from '../playwright/AdminFiltersHarness';
import { RecordDetailsHarness } from '../playwright/RecordDetailsHarness';

const preference = 'gredice.entityDetails.propertiesPanel';

for (const width of [390, 820]) {
    test(`details open on demand and return focus at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate(
            (key) => localStorage.setItem(key, 'open'),
            preference,
        );
        const record = await mount(<RecordDetailsHarness />);
        const trigger = record.getByRole('button', {
            name: 'Detalji',
            exact: true,
        });
        await expect(record.getByRole('link')).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Uredi ulogu' }),
        ).toHaveCount(0);
        await trigger.click();
        const dialog = page.getByRole('dialog', { name: 'Detalji zapisa' });
        await expect(dialog).toBeVisible();
        await expect(
            dialog.getByRole('button', { name: 'Uredi ulogu' }),
        ).toBeVisible();
        const close = dialog.getByRole('button', { name: 'Zatvori detalje' });
        await expect(close).toBeInViewport();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
        await trigger.click();
        await close.click();
        await expect(dialog).toHaveCount(0);
        expect(
            await page.evaluate((key) => localStorage.getItem(key), preference),
        ).toBe('open');
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect(
            record.getByRole('region', { name: 'Detalji zapisa' }),
        ).toBeVisible();
        await record.getByRole('button', { name: 'Sakrij detalje' }).click();
        await expect
            .poll(() =>
                page.evaluate((key) => localStorage.getItem(key), preference),
            )
            .toBe('closed');
        await page.setViewportSize({ width, height: 800 });
        await trigger.click();
        await close.click();
        await page.setViewportSize({ width: 1280, height: 800 });
        await expect(
            record.getByRole('button', { name: 'Prikaži detalje' }),
        ).toBeVisible();
    });
}

for (const width of [390, 1280]) {
    test(`explicit all, defaults and query preservation at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 800 });
        const list = await mount(<AdminFiltersHarness />);
        await list
            .getByRole('button', { name: /Ukloni filtar: Zadnjih 90 dana/ })
            .click();
        await expect(page).toHaveURL(/users\?q=test&from=all$/);
        await expect(list.getByText('Sve vrijeme')).toBeVisible();
        const open = list.getByRole('button', { name: /^Filtri/ });
        await open.click();
        if (width < 768) {
            await page.getByLabel('Uloga korisnika').selectOption('farmer');
            await page
                .getByRole('button', { name: 'Primijeni filtre' })
                .click();
        } else {
            await page
                .getByRole('menuitem', { name: 'Poljoprivrednik' })
                .click();
        }
        await expect(page).toHaveURL(/q=test&from=all&role=farmer/);
        await open.click();
        await page.getByText('Očisti filtre', { exact: true }).click();
        await expect(page).toHaveURL(/users\?q=test&from=all$/);
        await open.click();
        await page.getByText('Vrati zadano', { exact: true }).click();
        await expect(page).toHaveURL(/users\?q=test$/);
        await expect(list.getByText('Zadnjih 30 dana')).toBeVisible();
        await list
            .getByRole('button', { name: 'Ukloni filtar: Zadnjih 30 dana' })
            .click();
        await list.getByRole('button', { name: 'Očisti pretragu' }).click();
        await expect(page).toHaveURL(/users\?from=all$/);
        await expect(list.getByRole('searchbox')).toHaveValue('');
        // The standalone browser fixture submits Next's form as a native GET.
        await list.getByRole('searchbox').fill('Đuro');
        await list.getByRole('button', { name: 'Traži' }).click();
        await expect(page).toHaveURL(/users\?from=all&q=%C4%90uro$/);
    });
}

test('account search can widen the period without losing the role or member name', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const list = await mount(<AdminFiltersHarness accounts />);
    await list.getByRole('button', { name: /^Filtri/ }).click();
    await page.getByLabel('Uloga korisnika').selectOption('farmer');
    await page.getByRole('button', { name: 'Primijeni filtre' }).click();
    await expect(list.getByRole('status')).toHaveText('Računi: 0');
    await expect(
        list.getByRole('link', { name: 'Traži u svim razdobljima (2)' }),
    ).toHaveAttribute('href', '/admin/accounts?q=test&role=farmer&from=all');
});

test('phone visits leave an unset desktop preference alone', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const record = await mount(<RecordDetailsHarness />);
    await record.getByRole('button', { name: 'Detalji', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(
        await page.evaluate((key) => localStorage.getItem(key), preference),
    ).toBeNull();
});
