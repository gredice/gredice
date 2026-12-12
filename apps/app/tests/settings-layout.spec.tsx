import { expect, test } from '@playwright/experimental-ct-react';
import { SettingsLayoutStory } from './SettingsLayoutStory';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({ json: { displayName: 'Ana' } }),
    );
});

test('settings replaces the previous module, including on integration subpages', async ({
    mount,
    page,
}) => {
    const component = await mount(
        <SettingsLayoutStory pathname="/admin/schedule" />,
    );
    const nav = page.getByRole('navigation', {
        name: 'Administracijski izbornik',
    });
    const panel = nav.locator('[data-gredice-admin-nav-panel]');
    await expect(
        panel.getByRole('heading', { name: 'Upravljanje' }),
    ).toBeVisible();
    await component.update(<SettingsLayoutStory />);
    await expect(
        panel.getByRole('heading', { name: 'Postavke' }),
    ).toBeVisible();
    await expect(panel.getByRole('link')).toHaveCount(6);
    await expect(
        panel.getByRole('link', { name: 'Povratne informacije' }),
    ).toHaveCount(0);
    await expect(
        panel.getByRole('button', { name: 'Povratne informacije' }),
    ).toBeVisible();
    await expect(
        panel.getByRole('button', { name: 'Backoffice' }),
    ).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Osobno' })).toBeVisible();
    await expect(panel.getByRole('link', { name: 'Općenito' })).toHaveAttribute(
        'aria-current',
        'location',
    );
    await expect(page.getByRole('main').getByRole('region')).toHaveCount(1);

    const gear = nav.getByRole('link', { name: 'Postavke' });
    await expect(gear).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('button', { name: 'Početna' }).click();
    await expect(gear).not.toHaveAttribute('aria-current');
    await gear.click();
    await expect(
        panel.getByRole('heading', { name: 'Postavke' }),
    ).toBeVisible();
    await component.update(
        <SettingsLayoutStory pathname="/admin/settings/integrations/social/reddit/install" />,
    );
    await expect(
        panel.getByRole('link', { name: 'Integracije' }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
        panel.getByRole('link', { name: 'Općenito' }),
    ).not.toHaveAttribute('aria-current');
});

test('follows deep links, search, history and unsaved edits', async ({
    mount,
    page,
}) => {
    await page.evaluate(() => {
        window.location.hash = 'integration-settings';
    });
    await mount(<SettingsLayoutStory />);
    const panel = page.locator('[data-gredice-admin-nav-panel]');
    const integrations = panel.getByRole('link', { name: 'Integracije' });
    const draft = page.getByRole('textbox', { name: 'ID kalendara' });
    await expect(draft).toBeHidden();
    await expect(
        page.getByRole('link', { name: /Dodaj račun – / }),
    ).toHaveCount(9);
    await expect(
        page.getByRole('link', { name: /Dodaj račun – Instagram/ }),
    ).toHaveAttribute(
        'href',
        '/admin/settings/integrations/social/instagram/install',
    );
    await page.getByText('Google kalendar', { exact: true }).click();
    await expect(integrations).toHaveAttribute('aria-current', 'location');
    await draft.fill('nedovršeno');
    const search = panel.getByRole('searchbox');
    await search.fill('instagram');
    await expect(integrations).toBeVisible();
    await search.fill('postavke slack');
    await search.press('Enter');
    await expect(page).toHaveURL(/#notification-settings$/);
    await expect(draft).toBeHidden();
    await expect(
        page.getByRole('region', { name: 'Obavijesti', exact: true }),
    ).toBeVisible();
    await page.goBack();
    await expect(draft).toHaveValue('nedovršeno');
    await expect(integrations).toHaveAttribute('aria-current', 'location');
    await page.goForward();
    await expect(
        panel.getByRole('link', { name: 'Obavijesti', exact: true }),
    ).toHaveAttribute('aria-current', 'location');
    await page.evaluate(() => {
        window.location.hash = 'feedback-settings';
    });
    await expect(page.getByRole('region', { name: 'Općenito' })).toBeVisible();
});

test('filtered quick links submit every selection and never save on search Enter', async ({
    mount,
    page,
}) => {
    await mount(<SettingsLayoutStory />);
    await page.getByRole('link', { name: 'Kontrolna ploča' }).click();
    const search = page.getByRole('searchbox', {
        name: 'Pretraži brze poveznice',
    });
    const save = page.getByRole('button', { name: 'Spremi brze poveznice' });
    await search.fill('biljka');
    await search.press('Enter');
    await expect(page.locator('html')).not.toHaveAttribute(
        'data-saved-quick-actions',
    );
    await page.getByRole('checkbox', { name: 'Biljka' }).check();
    await search.clear();
    await page.getByRole('button', { name: 'Samo odabrane (4)' }).click();
    await expect(page.getByRole('checkbox')).toHaveCount(4);
    await page.getByRole('checkbox', { name: 'Gredice' }).click();
    await expect(page.getByRole('checkbox', { name: 'Gredice' })).toHaveCount(
        0,
    );
    await search.fill('nepoznato');
    await expect(
        page.getByText('Nema poveznica za ovu pretragu.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Prikaži sve poveznice' }).click();
    await search.fill('kosarice');
    await expect(
        page.getByRole('checkbox', { name: 'Košarice' }),
    ).toBeVisible();
    await save.click();
    await expect(page.locator('html')).toHaveAttribute(
        'data-saved-quick-actions',
        JSON.stringify([
            'builtin:schedule',
            'builtin:approvals',
            'entity:plants',
        ]),
    );
    await expect(
        page.getByText('Brze poveznice su uspješno spremljene.'),
    ).toBeVisible();
});

test('tablet keeps the section switcher available with the panel closed', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 820, height: 900 });
    await mount(<SettingsLayoutStory />);
    const switcher = page.getByRole('button', { name: /promijeni odjeljak/ });
    await expect(switcher).toBeHidden();
    await page.getByRole('button', { name: 'Sakrij navigaciju' }).click();
    await switcher.press('Enter');
    await page
        .getByRole('menuitem', { name: 'Osobne obavijesti' })
        .press('Enter');
    await expect(switcher).toHaveText('Osobne obavijesti');
    await expect(switcher).toBeFocused();
    await page
        .getByRole('navigation', { name: 'Administracijski izbornik' })
        .getByRole('link', { name: 'Postavke' })
        .click();
    await expect(
        page.getByRole('link', { name: 'Osobne obavijesti' }),
    ).toHaveAttribute('aria-current', 'location');
    await expect(switcher).toBeHidden();
});

test('mobile menu and drawer share the category and stay within the viewport', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mount(<SettingsLayoutStory />);
    const switcher = page.getByRole('button', { name: /promijeni odjeljak/ });
    await switcher.click();
    await expect(
        page.getByRole('menuitem', { name: 'Povratne informacije' }),
    ).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Kontrolna ploča' }).click();
    await expect(
        page.getByRole('button', { name: 'Spremi brze poveznice' }),
    ).toBeInViewport();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
    await page.getByRole('button', { name: 'Otvori izbornik' }).click();
    const drawer = page.getByRole('dialog');
    await expect(
        drawer.getByRole('link', { name: 'Kontrolna ploča' }),
    ).toHaveAttribute('aria-current', 'location');
    await drawer.getByRole('link', { name: 'Osobne obavijesti' }).click();
    await expect(drawer).toBeHidden();
    await expect(switcher).toHaveText('Osobne obavijesti');
    await expect(
        page.getByRole('region', { name: 'Osobne obavijesti' }),
    ).toBeVisible();
});

test('keyboard focus stays clear of the quick link filters and save bar', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 720 });
    await mount(<SettingsLayoutStory />);
    await page.getByRole('button', { name: /promijeni odjeljak/ }).click();
    await page.getByRole('menuitem', { name: 'Kontrolna ploča' }).click();
    const checkboxes = page.getByRole('checkbox');
    await checkboxes.first().focus();
    const count = await checkboxes.count();
    expect(count).toBeGreaterThan(30);
    for (let index = 1; index < count; index++) {
        await page.keyboard.press('Tab');
        const visible = await checkboxes.nth(index).evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            const top = document.elementFromPoint(
                x + width / 2,
                y + height / 2,
            );
            return element === document.activeElement && element.contains(top);
        });
        expect(visible, `checkbox ${index}`).toBe(true);
    }
});
