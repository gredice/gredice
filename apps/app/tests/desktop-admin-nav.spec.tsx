import { expect, test } from '@playwright/experimental-ct-react';
import { DesktopAdminNavHarness } from '../playwright/DesktopAdminNavHarness';

test.beforeEach(async ({ page }) => {
    await page.route('**/api/users/current-claims', (route) =>
        route.fulfill({
            json: { displayName: 'Ana Novak', achievementCount: 10 },
        }),
    );
});

test('desktop sidebar is full-height, evenly inset, and aligned', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mount(<DesktopAdminNavHarness />);

    const nav = page.getByRole('navigation', {
        name: 'Administracijski izbornik',
    });
    const rail = nav.locator('[data-gredice-admin-nav-rail]');
    const panel = nav.locator('[data-gredice-admin-nav-panel]');
    const management = rail.getByRole('button', {
        name: 'Upravljanje, 119 na čekanju',
    });
    const sectionLabel = panel
        .getByRole('button', { name: 'Prikvačeno' })
        .getByText('Prikvačeno');
    const scheduleIcon = panel
        .getByRole('link', { name: 'Raspored' })
        .locator('svg');
    const searchField = panel.getByRole('searchbox').locator('..');

    const profile = rail.getByRole('button', { name: 'Ana Novak' });
    await expect(profile.getByText('AN', { exact: true })).toBeVisible();
    await expect(profile).toHaveAccessibleName('AN Razina 5 Ana Novak');
    await expect(management.getByText('99+')).toBeVisible();
    expect(await rail.boundingBox()).toMatchObject({ x: 0, y: 0, height: 900 });
    expect(await rail.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
        0,
    );
    const panelBounds = await panel.boundingBox();
    const searchBounds = await searchField.boundingBox();
    if (!searchBounds || !panelBounds)
        throw new Error('Sidebar panel is hidden');
    expect(searchBounds.x - panelBounds.x).toBeCloseTo(
        panelBounds.x + panelBounds.width - searchBounds.x - searchBounds.width,
    );
    expect((await sectionLabel.boundingBox())?.x).toBe(
        (await scheduleIcon.boundingBox())?.x,
    );

    await page.evaluate(() => window.scrollTo(0, 250));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(250);
    expect(await rail.boundingBox()).toMatchObject({ y: 0, height: 900 });

    await page.getByRole('button', { name: 'Sakrij navigaciju' }).click();
    await expect(panel).toBeHidden();
    await expect.poll(async () => (await nav.boundingBox())?.width).toBe(56);
    await expect(rail.getByRole('link', { name: 'Postavke' })).toBeVisible();

    await management.click();
    await expect(
        panel.getByRole('heading', { name: 'Upravljanje' }),
    ).toBeVisible();
    await expect.poll(async () => (await nav.boundingBox())?.width).toBe(312);
});

test('a count that failed to load is marked instead of looking like zero', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mount(<DesktopAdminNavHarness pendingApprovalTasksCount={null} />);

    const nav = page.getByRole('navigation', {
        name: 'Administracijski izbornik',
    });
    const management = nav.getByRole('button', {
        name: 'Upravljanje, broj stavki na čekanju trenutačno nije dostupan',
    });
    await expect(management.getByText('?')).toBeVisible();
    await management.click();
    const approvals = nav.getByRole('link', {
        name: 'Odobrenja Broj trenutačno nije dostupan',
    });
    await expect(approvals.getByText('?')).toBeVisible();
    await expect(
        nav.getByRole('link', { name: 'Raspored', exact: true }).getByText('?'),
    ).toHaveCount(0);
});

test('short desktop sidebar scrolls vertically in the rail and module panel', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 768, height: 240 });
    await mount(<DesktopAdminNavHarness />);

    const rail = page.locator('[data-gredice-admin-nav-rail]');
    const panel = page.locator('[data-gredice-admin-nav-panel]');
    const management = rail.getByRole('button', {
        name: 'Upravljanje, 119 na čekanju',
    });
    await management.click();
    const reports = panel.getByRole('button', { name: 'Izvještaji' });
    await reports.scrollIntoViewIfNeeded();
    await expect(reports).toBeInViewport();
    const settings = rail.getByRole('link', { name: 'Postavke' });
    await settings.scrollIntoViewIfNeeded();
    await expect(settings).toBeInViewport();
    expect(await rail.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await rail.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
        0,
    );
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
        ),
    ).toBe(0);
});

test('communication has a single Email destination', async ({
    mount,
    page,
}) => {
    await mount(<DesktopAdminNavHarness />);
    const rail = page.locator('[data-gredice-admin-nav-rail]');
    await rail.getByRole('button', { name: 'Komunikacija' }).click();
    const panel = page.locator('[data-gredice-admin-nav-panel]');
    const messages = panel.getByRole('button', { name: 'Poruke' });
    if ((await messages.getAttribute('aria-expanded')) === 'false')
        await messages.click();
    await expect(
        panel.getByRole('link', { name: 'Email', exact: true }),
    ).toHaveAttribute('href', '/admin/communication/emails');
    await expect(
        panel.getByRole('link', { name: /Novi email|Poslani emailovi/ }),
    ).toHaveCount(0);
});

test('the publishing route selects the single planner link and its former name remains searchable', async ({
    mount,
    page,
}) => {
    await mount(<DesktopAdminNavHarness pathname="/admin/social-publishing" />);
    const panel = page.locator('[data-gredice-admin-nav-panel]');
    const planner = panel.getByRole('link', { name: 'Planer objava' });
    await expect(planner).toHaveAttribute('aria-current', 'page');
    await expect(planner).toHaveAttribute('href', '/admin/social-planner');
    await expect(
        panel.getByRole('link', { name: 'Društvene objave' }),
    ).toHaveCount(0);
    await panel.getByRole('searchbox').fill('drustvene objave');
    await expect(planner).toHaveCount(1);
    await expect(planner).toBeVisible();
});
