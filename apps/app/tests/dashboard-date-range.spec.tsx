import { expect, test } from '@playwright/experimental-ct-react';
import { AdminDashboardHarness } from '../playwright/AdminDashboardHarness';

for (const width of [1280, 390]) {
    test(`page-level period controls and grouped statistics at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        const dashboard = await mount(<AdminDashboardHarness custom />);
        const controls = dashboard
            .getByTestId('admin-page-header-slot')
            .getByRole('group', {
                name: 'Period nadzorne ploče',
            });
        await expect(
            controls.getByRole('combobox', { name: 'Odaberi period' }),
        ).toBeVisible();
        const controlsBox = await controls.boundingBox();
        const headingBox = await dashboard
            .getByRole('heading', { name: 'Računi i korisnici' })
            .boundingBox();
        expect(
            controlsBox &&
                headingBox &&
                controlsBox.y + controlsBox.height <= headingBox.y,
        ).toBeTruthy();
        await expect(controls.getByLabel('Od', { exact: true })).toHaveValue(
            '2026-10-01',
        );
        await controls.getByLabel('Do', { exact: true }).fill('2026-09-30');
        await expect(
            controls.getByRole('button', { name: 'Primijeni' }),
        ).toBeDisabled();
        await expect(
            controls.getByText('Datum početka mora biti prije datuma kraja.'),
        ).toBeVisible();
        await controls.getByLabel('Do', { exact: true }).fill('2026-10-30');
        await controls.getByRole('button', { name: 'Primijeni' }).click();
        await expect(page).toHaveURL(
            /period=custom&from=2026-10-01&to=2026-10-30/,
        );
        for (const caption of [
            'Registracije korisnika u odabranom periodu',
            'Trajanje radnji u odabranom periodu',
            'Zarađeni i potrošeni suncokreti u odabranom periodu',
        ]) {
            const table = dashboard.getByRole('table', {
                name: caption,
                includeHidden: true,
            });
            await table
                .locator('xpath=ancestor::details')
                .locator('summary')
                .click();
            await expect(table.locator('tbody tr')).toHaveCount(6);
            await expect(table.locator('tbody tr').first()).toContainText(
                '1. 10.',
            );
            await expect(table.locator('tbody tr').last()).toContainText(
                '30. 10.',
            );
        }
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
        ).toBeTruthy();
    });
}

test('preset period picker shares the breadcrumb header row', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const dashboard = await mount(<AdminDashboardHarness days={7} />);
    const header = dashboard.getByTestId('admin-page-header-slot');
    const select = header.getByRole('combobox', { name: 'Odaberi period' });
    await expect(select).toBeVisible();
    const headerBox = await header.boundingBox();
    const selectBox = await select.boundingBox();
    expect(
        headerBox && selectBox && headerBox.height <= selectBox.height + 8,
    ).toBeTruthy();
});

test('single-day statistics render one daily row', async ({ mount }) => {
    const dashboard = await mount(<AdminDashboardHarness days={1} />);
    const table = dashboard.getByRole('table', {
        name: 'Registracije korisnika u odabranom periodu',
        includeHidden: true,
    });
    await table.locator('xpath=ancestor::details').locator('summary').click();
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(table.locator('tbody td')).toHaveText('1');
});

test('dashboard destinations are keyboard-accessible links', async ({
    mount,
}) => {
    const dashboard = await mount(<AdminDashboardHarness />);
    for (const [name, href] of [
        [/^Računi · Ukupno/, '/admin/accounts?from=all'],
        [/^Korisnici · Ukupno/, '/admin/users?from=all'],
        [
            /^Korisnici · Novi u razdoblju/,
            '/admin/users?from=2026-10-01..2026-10-30',
        ],
        [/^Raspored$/, '/admin/schedule'],
        [/^Registracije$/, '/admin/statistics/users'],
    ] as const) {
        const link = dashboard.getByRole('link', { name });
        await expect(link).toHaveAttribute('href', href);
        await link.focus();
        await expect(link).toBeFocused();
    }
    await expect(
        dashboard.getByRole('link', { name: /^(Blokovi|Događaji)/ }),
    ).toHaveCount(0);
});

test('dashboard links carry the visible dates and bypass independent list defaults', async ({
    mount,
}) => {
    const dashboard = await mount(<AdminDashboardHarness days={7} />);
    for (const [label, path, extra] of [
        ['Računi', 'accounts', ''],
        ['Korisnici', 'users', ''],
        ['Farme', 'farms', ''],
        ['Vrtovi', 'gardens', ''],
        ['Gredice', 'raised-beds', '&status=all'],
        ['Transakcije', 'transactions', ''],
        ['Zahtjevi za dostavu', 'delivery/requests', '&status=all'],
    ]) {
        await expect(
            dashboard.getByRole('link', {
                name: new RegExp(`^${label} · Ukupno`),
            }),
        ).toHaveAttribute('href', `/admin/${path}?from=all${extra}`);
        await expect(
            dashboard.getByRole('link', {
                name: new RegExp(`^${label} · Novi u razdoblju`),
            }),
        ).toHaveAttribute(
            'href',
            `/admin/${path}?from=2026-10-01..2026-10-07${extra}`,
        );
    }
});

for (const [width, days] of [
    [1280, 7],
    [768, 1],
    [390, 30],
]) {
    test(`active user chart keeps all ${days} daily snapshots at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        const dashboard = await mount(
            <AdminDashboardHarness days={days} custom={days === 30} />,
        );
        const name = 'Aktivni korisnici po danu';
        const chart = dashboard.getByRole('application', { name });
        await expect(chart).toBeVisible();
        if (days === 1) {
            await expect(chart.locator('.recharts-line-dot')).toHaveCount(3);
        } else {
            await expect(chart.locator('.recharts-line-curve')).toHaveCount(3);
        }
        const section = dashboard.getByRole('region', {
            name: 'Računi i korisnici',
        });
        await chart.focus();
        await chart.press('ArrowRight');
        await expect(
            section.locator('.recharts-tooltip-wrapper'),
        ).toContainText('2026.');
        const summary = section.locator('summary');
        await summary.press('Enter');
        const table = section.getByRole('table', { name });
        await expect(table.locator('thead th')).toHaveText([
            'Period',
            'DAU',
            'WAU',
            'MAU',
        ]);
        await expect(table.locator('tbody tr')).toHaveCount(days);
        await expect(
            table.locator('tbody tr').first().locator('td'),
        ).toHaveText(['2', '8', '14']);
        await expect(
            table.locator('tbody tr').last().locator('th'),
        ).toContainText(`${days}. 10. 2026.`);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
        ).toBeTruthy();
    });
}

test('active user chart explains an inactive period', async ({ mount }) => {
    const dashboard = await mount(<AdminDashboardHarness emptyActivity />);
    await expect(
        dashboard.getByText('Nema aktivnih korisnika u odabranom periodu.'),
    ).toBeVisible();
});
