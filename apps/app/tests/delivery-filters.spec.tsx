import { expect, test } from '@playwright/experimental-ct-react';
import { DeliveryFiltersHarness } from '../playwright/DeliveryFiltersHarness';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/admin/filter-views**', (route) =>
        route.fulfill({ json: [] }),
    );
});

for (const width of [390, 820, 1280]) {
    test(`today's pickups stage status and mode in one navigation at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 844 });
        const list = await mount(<DeliveryFiltersHarness />);
        const rows = list
            .getByRole('list', { name: 'Rezultati' })
            .getByRole('listitem');
        await expect(rows).toHaveText(['a', 'b', 'c', 'd']);
        if (width < 768) {
            await page
                .getByLabel('Odaberi prikaz')
                .selectOption({ label: 'Za danas' });
        } else {
            await page
                .getByRole('button', { name: 'Za danas', exact: true })
                .click();
        }
        await expect(rows).toHaveText(['a', 'b', 'c']);
        const start = page.url();
        // Chromium caps history.length at 50 in a reused component-test tab.
        const navigations: string[] = [];
        page.on('framenavigated', (frame) => {
            if (frame === page.mainFrame()) {
                navigations.push(frame.url());
            }
        });
        const status = page.getByRole('button', {
            name: /^Uredi filtar: Status /,
        });
        await status.click();
        await expect(
            page.getByRole('checkbox', { name: /^Spreman/ }),
        ).toHaveAccessibleDescription('Broj rezultata 2');
        await page.getByRole('checkbox', { name: /^U pripremi/ }).check();
        await page.getByRole('checkbox', { name: /^Spreman/ }).check();
        await expect(
            page.getByRole('checkbox', { name: /^Aktivni statusi/ }),
        ).not.toBeChecked();
        await page.getByRole('button', { name: 'Svojstva' }).click();
        await page.getByLabel('Pretraži svojstva').fill('nacin');
        await page.getByRole('button', { name: 'Način dostave' }).click();
        const pickup = page.getByRole('checkbox', { name: 'Preuzimanje' });
        await expect(pickup).not.toHaveAttribute('aria-description');
        await pickup.check();
        await expect(page).toHaveURL(start);
        expect(navigations).toHaveLength(0);
        const apply = page.getByRole('button', { name: 'Primijeni filtre' });
        await expect(apply).toBeInViewport();
        await apply.click();
        await expect(rows).toHaveText(['a', 'b']);
        expect(navigations).toEqual([page.url()]);
        const applied = new URL(page.url()).searchParams;
        expect(applied.get('slot')).toBe('today');
        expect(applied.get('mode')).toBe('pickup');
        expect(applied.get('status')?.split(',').sort()).toEqual([
            'preparing',
            'ready',
        ]);
        await status.click();
        await page.getByRole('checkbox', { name: /^Spreman/ }).uncheck();
        await page.keyboard.press('Escape');
        await expect(apply).toHaveCount(0);
        await expect(status).toBeFocused();
        await expect(rows).toHaveText(['a', 'b']);
        expect(navigations).toEqual([page.url()]);
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        await page.goBack();
        await expect(page).toHaveURL(start);
        await expect(rows).toHaveText(['a', 'b', 'c']);
    });
}

test('nested OR remains a group alongside the simple active status filter', async ({
    mount,
    page,
}) => {
    const list = await mount(<DeliveryFiltersHarness />);
    await page.getByRole('button', { name: 'Dodaj filtar' }).click();
    await page.getByRole('button', { name: /Napredni filtar/ }).click();
    const join = page.getByLabel('Poveži uvjete');
    const property = page.getByLabel('Svojstvo', { exact: true });
    const apply = page.getByRole('button', { name: 'Primijeni filtre' });
    await join.selectOption('or');
    await expect(apply).toBeDisabled();
    await property.selectOption('status');
    await page.getByRole('checkbox', { name: /^Spreman/ }).check();
    await page.getByRole('button', { name: 'Grupa', exact: true }).click();
    await property.nth(1).selectOption('mode');
    await page.getByRole('checkbox', { name: 'Preuzimanje' }).check();
    await page
        .getByRole('button', { name: 'Uvjet', exact: true })
        .first()
        .click();
    await property.nth(2).selectOption('slot');
    await page.getByRole('radio', { name: 'Bez termina' }).check();
    await apply.click();
    await expect(
        list.getByRole('list', { name: 'Rezultati' }).getByRole('listitem'),
    ).toHaveText(['b', 'c', 'd']);
    const rules = new URL(page.url()).searchParams.get('rules');
    expect(JSON.parse(rules ?? 'null')).toEqual({
        join: 'or',
        rules: [
            { key: 'status', value: 'ready' },
            {
                join: 'and',
                rules: [
                    { key: 'mode', value: 'pickup' },
                    { key: 'slot', value: 'missing' },
                ],
            },
        ],
    });
    await page.getByRole('button', { name: /^Uredi filtar: Grupa/ }).click();
    await expect(join.first()).toHaveValue('or');
    await expect(join.nth(1)).toHaveValue('and');
    await page.getByRole('button', { name: 'Odustani' }).click();
    await page
        .getByRole('button', { name: /^Ukloni filtar: .*\(Grupa\)$/ })
        .click();
    await expect(
        list.getByRole('list', { name: 'Rezultati' }).getByRole('listitem'),
    ).toHaveText(['a', 'b', 'c', 'd']);
});

test('legacy date basis stays visible and migrates without losing fallback', async ({
    mount,
    page,
}) => {
    const list = await mount(
        <DeliveryFiltersHarness search="date=slot&from=today" />,
    );
    await expect(
        page.getByRole('button', {
            name: 'Uredi filtar: Termin ili datum izrade Danas',
        }),
    ).toBeVisible();
    await expect(
        list.getByRole('list', { name: 'Rezultati' }).getByRole('listitem'),
    ).toHaveText(['a', 'b', 'c', 'd']);
    await page
        .getByRole('button', { name: /^Ukloni filtar: Aktivni statusi/ })
        .click();
    await expect(
        list.getByRole('list', { name: 'Rezultati' }).getByRole('listitem'),
    ).toHaveText(['a', 'b', 'c', 'd', 'e']);
    const params = new URL(page.url()).searchParams;
    expect(params.has('date')).toBe(false);
    expect(params.get('legacySlot')).toBe('today');
    expect(params.get('from')).toBe('all');
});

test('personal views retain relative dates, restore edits and share only list settings', async ({
    mount,
    page,
}) => {
    const name = 'Današnja preuzimanja';
    const id = 'a4f3afab-fb85-431c-95c3-66a3bc172cb0';
    const views: {
        id: string;
        name: string;
        values: Record<string, string>;
    }[] = [];
    const writes: string[] = [];
    await page.route('**/api/admin/filter-views**', async (route) => {
        const request = route.request();
        expect(new URL(request.url()).searchParams.get('path')).toBe(
            '/admin/delivery/requests',
        );
        if (request.method() === 'GET') return route.fulfill({ json: views });
        const body = request.postDataJSON();
        writes.push(body.action);
        if (body.action === 'delete') {
            expect(body.id).toBe(id);
            views.length = 0;
            return route.fulfill({ status: 204 });
        }
        const view = { id, name: body.name, values: body.values };
        views.push(view);
        return route.fulfill({ status: 201, json: view });
    });
    const list = await mount(
        <DeliveryFiltersHarness search="page=5&cursor=cut&sort=createdAt&direction=desc&from=all&slot=today&mode=pickup&status=preparing%2Cready&q=1&unrelated=other" />,
    );
    const rows = list
        .getByRole('list', { name: 'Rezultati' })
        .getByRole('listitem');
    await expect(rows).toHaveText(['a', 'b']);
    await page.getByRole('button', { name: 'Spremi kao…' }).click();
    await page.getByLabel('Naziv osobnog prikaza').fill(name);
    const includeSearch = page.getByLabel('Spremi i pretragu');
    await expect(includeSearch).not.toBeChecked();
    await includeSearch.check();
    await page.getByRole('button', { name: 'Spremi', exact: true }).click();
    const personal = page.getByRole('button', { name, exact: true });
    await expect(personal).toHaveAttribute('aria-pressed', 'true');
    const stored = views[0].values;
    expect(stored).toMatchObject({
        q: '1',
        slot: 'today',
        from: 'all',
        sort: 'createdAt',
        direction: 'desc',
        status: 'preparing,ready',
        mode: 'pickup',
    });
    for (const key of ['page', 'cursor', 'unrelated']) {
        expect(stored).not.toHaveProperty(key);
    }
    await page
        .getByRole('button', { name: /^Ukloni filtar: Preuzimanje/ })
        .click();
    await expect(rows).toHaveText(['a', 'b', 'c']);
    await page.getByRole('button', { name: 'Vrati prikaz' }).click();
    await expect(rows).toHaveText(['a', 'b']);
    await expect(
        page.getByRole('button', { name: 'Vrati prikaz' }),
    ).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get('unrelated')).toBe('other');
    expect(writes).toEqual(['create']);

    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            value: {
                async writeText(value: string) {
                    document.documentElement.dataset.filterShare = value;
                },
            },
        });
    });
    await page
        .getByRole('button', { name: 'Kopiraj poveznicu s filtrima' })
        .click();
    await expect(page.getByText('Poveznica je kopirana.')).toBeVisible();
    const link = new URL(
        (await page.locator('html').getAttribute('data-filter-share')) ?? '',
    );
    expect(link.pathname).toBe('/admin/delivery/requests');
    expect(Object.fromEntries(link.searchParams)).toEqual(stored);
    await page.getByRole('button', { name: 'Izbriši prikaz' }).click();
    await page.getByRole('button', { name: 'Izbriši', exact: true }).click();
    await expect(personal).toHaveCount(0);
    expect(writes).toEqual(['create', 'delete']);
    await expect(rows).toHaveText(['a', 'b']);
});

test('Back restores the selected preset and a rejected saved view leaves it in place', async ({
    mount,
    page,
}) => {
    await page.route('**/api/admin/filter-views**', (route) =>
        route.fulfill({
            json: [
                { id: 'gone', name: 'Stari prikaz', values: { retired: 'no' } },
            ],
        }),
    );
    await mount(<DeliveryFiltersHarness />);
    const preset = page.getByRole('button', { name: 'Za danas', exact: true });
    await preset.click();
    await page
        .getByRole('button', { name: 'Bez termina', exact: true })
        .click();
    await expect(preset).toHaveAttribute('aria-pressed', 'false');
    await page.goBack();
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
    await page
        .getByRole('button', { name: 'Stari prikaz', exact: true })
        .click();
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
    await expect(
        page.getByText('Prikaz sadrži nepodržane filtre.', { exact: false }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', {
            name: 'Izbriši nedostupni prikaz „Stari prikaz”',
        }),
    ).toBeVisible();
});
