import { expect, test } from '@playwright/experimental-ct-react';
import {
    KnowledgeAdminNavHarness,
    OtherModuleHarness,
} from '../playwright/KnowledgeAdminNavHarness';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({ json: { displayName: 'Ana' } }),
    );
});

test('Knowledge pages, global search and other modules share one desktop sidebar', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const parents: (string | null)[] = [];
    await mount(
        <KnowledgeAdminNavHarness onCreate={(id) => parents.push(id)} />,
    );
    const nav = page.getByRole('navigation', {
        name: 'Administracijski izbornik',
    });
    const panel = nav.locator('[data-gredice-admin-nav-panel]');
    const knowledge = nav
        .locator('[data-gredice-admin-nav-rail]')
        .getByRole('button', { name: 'Baza znanja' });
    const tree = panel.getByRole('navigation', { name: 'Stranice prostora' });
    const current = tree.getByRole('link', { name: 'Sjetva' });
    await expect(knowledge).toHaveAttribute('aria-pressed', 'true');
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(panel.getByRole('link', { name: 'Baza znanja' })).toHaveCount(
        0,
    );
    await expect(current).toHaveAttribute('href', '/admin/knowledge/child');
    await expect(
        page
            .getByRole('main')
            .getByRole('navigation', { name: 'Stranice prostora' }),
    ).toHaveCount(0);
    await expect(page.getByTitle('Širina bočne trake')).toHaveCount(0);

    await nav.getByRole('button', { name: 'Upravljanje' }).click();
    await expect(tree).toBeHidden();
    await expect(panel.getByRole('link', { name: 'Raspored' })).toBeVisible();
    const search = panel.getByRole('searchbox', {
        name: 'Traži stranicu u svim modulima',
    });
    await search.fill('baza znanja');
    await expect(
        panel.getByRole('link', { name: 'Baza znanja' }),
    ).toHaveAttribute('href', '/admin/knowledge');
    await knowledge.click();
    await expect(search).toHaveValue('');
    await expect(current).toBeVisible();

    await page
        .getByRole('button', { name: 'Sakrij navigaciju' })
        .press('Control+Backslash');
    await expect(panel).toBeHidden();
    await expect(knowledge).toBeVisible();
    await page.getByRole('button', { name: 'Prikaži navigaciju' }).click();
    await tree.getByTitle('Dodaj u glavni sadržaj').click();
    await tree.getByTitle('Dodaj podstranicu · Priručnik').click();
    await expect.poll(() => parents).toEqual([null, 'guide']);
});

test('the mobile admin drawer owns nested page actions, creation and knowledge search', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const parents: (string | null)[] = [];
    await mount(
        <KnowledgeAdminNavHarness onCreate={(id) => parents.push(id)} />,
    );
    const opener = page.getByRole('button', { name: 'Otvori izbornik' });
    const drawer = page.getByRole('dialog', {
        name: 'Administracijski izbornik',
    });
    const panel = drawer.locator('[data-gredice-admin-nav-panel]');
    await expect(page.getByTitle('Otvori navigaciju')).toHaveCount(0);
    await opener.click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(panel.getByRole('link', { name: 'Sjetva' })).toBeVisible();

    await panel.getByRole('button', { name: 'Radnje · Priručnik' }).click();
    await page.getByRole('menuitem', { name: 'Preimenuj' }).click();
    const rename = page.getByRole('dialog', { name: 'Preimenuj' });
    await expect(rename.getByLabel('Naziv stranice')).toHaveValue('Priručnik');
    await rename.getByRole('button', { name: 'Odustani' }).click();
    await expect(rename).toBeHidden();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await panel.getByTitle('Dodaj podstranicu · Priručnik').click();
    await expect.poll(() => parents).toEqual(['guide']);
    await expect(drawer).toBeHidden();
    await opener.click();
    await panel.getByRole('button', { name: /Pretraži/ }).click();
    const search = page.getByRole('dialog', { name: 'Pretraži sve prostore' });
    await expect(drawer).toBeHidden();
    await search.getByRole('searchbox').fill('sjetva');
    await expect(search.getByRole('link', { name: 'Sjetva' })).toHaveAttribute(
        'href',
        '/admin/knowledge/child',
    );
    await page.keyboard.press('Escape');
    await expect(search).toBeHidden();
    await expect(opener).toBeVisible();
});

test('other modules lazily request the outline and discard it after leaving Knowledge', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 840 });
    let requests = 0;
    await mount(<OtherModuleHarness request={async () => ++requests > 1} />);
    const nav = page.getByRole('navigation', {
        name: 'Administracijski izbornik',
    });
    const knowledge = nav.getByRole('button', { name: 'Baza znanja' });
    const guide = nav.getByRole('link', { name: /^Priručnik/ });
    await expect(knowledge).toBeVisible();
    expect(requests).toBe(0);
    await knowledge.click();
    await expect(
        nav.getByRole('link', { name: 'Baza znanja' }),
    ).toHaveAttribute('href', '/admin/knowledge');
    await nav.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await expect(guide).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Baza znanja' })).toHaveCount(0);
    expect(requests).toBe(2);
    await nav.getByRole('button', { name: 'Upravljanje' }).click();
    await expect(guide).toHaveCount(0);
    await knowledge.click();
    await expect(guide).toBeVisible();
    expect(requests).toBe(3);
});

test('a missing section leaves the Knowledge link available in the drawer', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<OtherModuleHarness request={async () => null} />);
    await page.getByRole('button', { name: 'Otvori izbornik' }).click();
    const drawer = page.getByRole('dialog', {
        name: 'Administracijski izbornik',
    });
    await drawer.getByRole('button', { name: 'Baza znanja' }).click();
    await expect(
        drawer.getByRole('link', { name: 'Baza znanja' }),
    ).toHaveAttribute('href', '/admin/knowledge');
    await expect(drawer.getByRole('alert')).toHaveCount(0);
});

test('creating a page from another module respects its unsent message warning', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<OtherModuleHarness draft request={async () => true} />);
    await page.getByRole('button', { name: 'Otvori izbornik' }).click();
    const drawer = page.getByRole('dialog', {
        name: 'Administracijski izbornik',
    });
    await drawer.getByRole('button', { name: 'Baza znanja' }).click();
    const location = page.url();
    const prompts: string[] = [];
    page.on('dialog', async (dialog) => {
        prompts.push(dialog.message());
        await dialog.dismiss();
    });
    for (const title of [
        'Dodaj u glavni sadržaj',
        'Dodaj podstranicu · Priručnik',
    ]) {
        const link = drawer.getByTitle(title);
        await expect(link).toHaveAttribute(
            'href',
            /\/admin\/knowledge\/.+\?new=1&section=team/,
        );
        await expect(
            drawer.getByRole('link', { name: 'Baza znanja' }),
        ).toHaveCount(0);
        await link.click();
        await expect(drawer).toBeVisible();
        expect(page.url()).toEqual(location);
    }
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain('Email nije poslan');
});
