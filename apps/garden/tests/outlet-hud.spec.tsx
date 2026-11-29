import { expect, test } from '@playwright/experimental-ct-react';
import { OutletHudStory } from './OutletHudStory';

test('keeps the Outlet control hidden while offers are loading', async ({
    mount,
    page,
}) => {
    await mount(<OutletHudStory loading />);

    await expect(
        page.getByRole('link', { name: 'Outlet sadnica' }),
    ).toHaveCount(0);
    await expect(page.locator('[data-outlet-hud-shell="true"]')).toHaveCount(0);
});

test('does not request or poll for Outlet offers while the HUD is disabled', async ({
    mount,
    page,
}) => {
    let outletRequests = 0;
    await page.route('**/api/gredice/api/outlet/offers**', async (route) => {
        outletRequests += 1;
        await route.fulfill({ json: { items: [] }, status: 200 });
    });

    await mount(<OutletHudStory enabled={false} />);
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => resolve()),
                );
            }),
    );

    expect(outletRequests).toBe(0);
    await expect(
        page.getByRole('link', { name: 'Outlet sadnica' }),
    ).toHaveCount(0);
});

test('outlet HUD links directly to the 3D garden and keeps the inventory badge', async ({
    mount,
    page,
}) => {
    await mount(<OutletHudStory />);

    const outletLink = page.getByRole('link', {
        name: 'Outlet sadnica',
    });
    const availabilityBadge = outletLink.locator(
        '[data-outlet-availability-badge]',
    );
    const outletIcon = outletLink.locator('[data-outlet-trigger-icon]');
    const outletHudShell = page.locator('[data-outlet-hud-shell]');

    await expect(outletLink).toBeVisible();
    // The link is a large carrot medallion with no label under it.
    await expect(outletHudShell).toHaveCSS('width', '56px');
    await expect(outletHudShell).toHaveCSS('height', '56px');
    await expect(outletHudShell).toHaveCSS('border-radius', '9999px');
    await expect(
        outletHudShell.locator('[data-game-medallion][data-tone="carrot"]'),
    ).toBeVisible();
    await expect(outletLink).toHaveAccessibleName('Outlet sadnica');
    await expect(outletLink).toHaveAttribute('href', '/outlet');
    await expect(outletIcon).toHaveAttribute(
        'src',
        '/assets/hud/outlet-seedling-price-tag.webp',
    );
    await expect(availabilityBadge).toHaveText('4');
    // The count sits in the red game badge, which never takes the pointer.
    const badge = outletLink.locator('[data-game-badge]');
    await expect(badge).toHaveCSS('pointer-events', 'none');
    await expect(badge).toHaveCSS('background-color', 'rgb(217, 50, 36)');
    await expect(
        page.getByRole('dialog', { name: 'Outlet sadnica' }),
    ).toHaveCount(0);
});
