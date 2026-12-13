import { expect, test } from '@playwright/experimental-ct-react';
import { FilterEditorHarness } from '../playwright/FilterEditorHarness';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/admin/filter-views**', (route) =>
        route.fulfill({ json: [] }),
    );
});

test('phone lookup retries, pins duplicate names across searches and commits one draft', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const accounts = [
        { value: '17', label: 'Iva Žunić · 17' },
        { value: '18', label: 'Iva Žunić · 18' },
        { value: '23', label: 'Ana Đurić · 23' },
    ];
    let attempts = 0;
    await page.route('**/api/admin/filter-options?**', (route) => {
        const query = new URL(route.request().url()).searchParams;
        if (query.get('source') !== 'account') return route.abort();
        if (query.get('q') === 'zunic') {
            attempts++;
            return attempts === 1
                ? route.fulfill({ status: 503 })
                : route.fulfill({ json: accounts.slice(0, 2) });
        }
        return route.fulfill({
            json: query.get('q') === 'duric' ? [accounts[2]] : [],
        });
    });
    const list = await mount(
        <FilterEditorHarness
            accounts={accounts}
            initial="accountId=17&page=5&cursor=next"
        />,
    );
    await list.getByRole('button', { name: 'Dodaj filtar' }).click();
    await page
        .getByRole('searchbox', { name: 'Pretraži svojstva' })
        .fill('racun');
    await expect(page.getByRole('button', { name: 'Korisnik' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Račun', pressed: true }).click();
    const search = page.getByRole('searchbox', {
        name: 'Pretraži vrijednosti',
    });
    const first = page.getByRole('checkbox', { name: accounts[0].label });
    const second = page.getByRole('checkbox', { name: accounts[1].label });
    await search.fill('zunic');
    await expect(page.getByText('Dohvat nije uspio.')).toBeVisible();
    await expect(first).toBeChecked();
    await page.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await second.check();
    await expect(first).toHaveCount(1);
    await search.fill('duric');
    await expect(
        page.getByRole('checkbox', { name: accounts[2].label }),
    ).toBeVisible();
    await expect(second).toBeChecked();
    await page
        .getByLabel('Uvjet')
        .selectOption({ label: 'Nijedan od odabranih' });
    await page.getByRole('button', { name: 'Svojstva' }).click();
    await page.getByRole('button', { name: 'Račun', pressed: true }).click();
    await expect(second).toBeChecked();
    await page.getByRole('button', { name: 'Svojstva' }).click();
    await page.getByRole('button', { name: 'Iznos', exact: true }).click();
    await page.getByLabel('Uvjet').selectOption({ label: 'Između' });
    await page.getByLabel('Od', { exact: true }).fill('12');
    await page.getByLabel('Do', { exact: true }).fill('3');
    const apply = page.getByRole('button', { name: 'Primijeni filtre' });
    await expect(apply).toBeDisabled();
    await page.getByLabel('Do', { exact: true }).fill('30');
    await expect(list.getByTestId('visits')).toHaveText('0');
    await apply.click();
    await expect(list.getByTestId('visits')).toHaveText('1');
    const params = new URL(page.url()).searchParams;
    expect(params.get('accountId')).toBe('!17,18');
    expect(params.get('amount')).toBe('between:12:30');
    expect(params.has('page')).toBe(false);
    expect(params.has('cursor')).toBe(false);
    await expect(
        list.getByRole('button', {
            name: /Uredi filtar: Račun Osim .*Žunić · 18/,
        }),
    ).toBeVisible();
});

test('custom dates preserve both calendar days when re-opened', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 820, height: 800 });
    const list = await mount(<FilterEditorHarness />);
    const edit = list.getByRole('button', { name: /Uredi filtar: Razdoblje/ });
    await edit.click();
    await page.getByRole('radio', { name: 'Prilagođeno razdoblje' }).check();
    const start = page.getByLabel('Od', { exact: true });
    const end = page.getByLabel('Do', { exact: true });
    const apply = page.getByRole('button', { name: 'Primijeni filtre' });
    await start.fill('2026-03-28');
    await expect(apply).toBeDisabled();
    await end.fill('2026-03-29');
    await apply.click();
    await expect(page).toHaveURL(/from=2026-03-28\.\.2026-03-29/);
    await edit.click();
    await expect(start).toHaveValue('2026-03-28');
    await expect(end).toHaveValue('2026-03-29');
});

test('text comparisons preserve punctuation and can switch to an empty value rule', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const list = await mount(<FilterEditorHarness />);
    await list.getByRole('button', { name: 'Dodaj filtar' }).click();
    await page.getByRole('button', { name: 'Razlog', exact: true }).click();
    const operator = page.getByLabel('Uvjet');
    const text = page.getByLabel('Vrijednost');
    const apply = page.getByRole('button', { name: 'Primijeni filtre' });
    await operator.selectOption({ label: 'Jednako' });
    await expect(apply).toBeDisabled();
    await text.fill('Poklon: siječanj');
    await apply.click();
    await expect(list.getByTestId('visits')).toHaveText('1');
    expect(new URL(page.url()).searchParams.get('reason')).toBe(
        'eq:Poklon: siječanj',
    );
    await list.getByRole('button', { name: /Uredi filtar: Razlog/ }).click();
    await expect(text).toHaveValue('Poklon: siječanj');
    await operator.selectOption({ label: 'Prazno' });
    await expect(text).toHaveCount(0);
    await apply.click();
    await expect(page).toHaveURL(/reason=empty/);
});
