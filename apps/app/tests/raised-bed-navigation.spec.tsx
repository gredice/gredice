import { expect, test } from '@playwright/experimental-ct-react';
import { RaisedBedNavigationHarness } from '../playwright/RaisedBedNavigationHarness';

test('preserves the physical bed search when changing status, including abandoned beds', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 390, height: 850 });
    await mount(<RaisedBedNavigationHarness list query="q=12" />);
    await page.getByRole('button', { name: /Ukloni filtar: Aktivna/ }).click();
    await expect(page).toHaveURL(/q=12&status=all/);
    await page.getByRole('button', { name: 'Dodaj filtar' }).click();
    await page.getByRole('button', { name: 'Status gredice' }).click();
    await page.getByRole('radio', { name: 'Napuštena' }).check();
    await page.getByRole('button', { name: 'Primijeni filtre' }).click();
    await expect(page).toHaveURL(/q=12&status=abandoned/);
});

test('defaults to fields, switching to the section picker on narrow screens', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mount(<RaisedBedNavigationHarness />);
    await expect(page.getByRole('link', { name: 'Polja' })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await expect(
        page.getByRole('link', { name: 'Obavijesti' }),
    ).toHaveAttribute('href', '/admin/raised-beds/42?section=notifications');
    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole('combobox', { name: 'Prikaz' }).click();
    await page.getByRole('option', { name: 'Radnje' }).click();
    await expect(page).toHaveURL(/raised-beds\/42\?section=operations$/);
    await expect(
        page.getByRole('link', { name: 'Učitaj starije' }),
    ).toHaveAttribute(
        'href',
        '/admin/raised-beds/42?section=operations&history=2',
    );
});

test('opens old per-field event links with their original scope and page while loading older results', async ({
    mount,
    page,
}) => {
    await mount(
        <RaisedBedNavigationHarness query="eventsPage=3&eventsField=0" />,
    );
    await expect(page.getByRole('link', { name: 'Događaji' })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await expect(
        page.getByRole('link', { name: 'Učitaj starije' }),
    ).toHaveAttribute(
        'href',
        '/admin/raised-beds/42?section=events&history=2&eventsPage=3&eventsField=0',
    );
});

test('bed sections and older history retain only the original list filters', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mount(
        <RaisedBedNavigationHarness query="q=Zelena&status=abandoned&from=all&section=operations&history=1&ignored=true" />,
    );
    const base = '/admin/raised-beds/42?q=Zelena&status=abandoned&from=all';
    await expect(page.getByRole('link', { name: 'Polja' })).toHaveAttribute(
        'href',
        `${base}&section=fields`,
    );
    await expect(
        page.getByRole('link', { name: 'Učitaj starije' }),
    ).toHaveAttribute('href', `${base}&section=operations&history=2`);
});
