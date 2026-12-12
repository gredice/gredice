import { expect, test } from '@playwright/experimental-ct-react';
import { FarmPage } from '../../components/FarmPage';
import { FarmNotificationListHarness } from '../../playwright/FarmNotificationListHarness';

test('filters unread and all notifications, then toggles read state', async ({
    mount,
    page,
}) => {
    await mount(<FarmNotificationListHarness />);

    await expect(page.getByText('Nova radnja')).toBeVisible();
    await expect(page.getByText('Stara obavijest')).toHaveCount(0);

    await page.getByRole('button', { name: /Prikaz obavijesti/ }).click();
    await page.getByRole('menuitemradio', { name: 'Sve' }).click();
    await expect(page.getByText('Stara obavijest')).toBeVisible();

    await page
        .getByRole('button', {
            name: 'Označi obavijest "Nova radnja" kao pročitanu',
        })
        .click();
    await page.getByRole('button', { name: /Prikaz obavijesti/ }).click();
    await page.getByRole('menuitemradio', { name: 'Nepročitane' }).click();
    await expect(page.getByText('Nova radnja')).toHaveCount(0);
});

test('marks all visible unread notifications as read', async ({
    mount,
    page,
}) => {
    await mount(<FarmNotificationListHarness />);

    await page
        .getByRole('button', { name: 'Označi sve kao pročitane' })
        .click();

    await expect(page.getByText('Nema nepročitanih obavijesti.')).toBeVisible();
    await page.getByRole('button', { name: /Prikaz obavijesti/ }).click();
    await page.getByRole('menuitemradio', { name: 'Sve' }).click();
    await expect(page.getByText('Nova radnja')).toBeVisible();
});

test('opens Farm raised-bed targets and safely ignores unsupported garden links', async ({
    mount,
    page,
}) => {
    await mount(<FarmNotificationListHarness />);

    await page.getByTestId('farm-notification-notification-raised-bed').click();
    await expect(page.getByTestId('opened-target')).toHaveText(
        '/raised-beds/42',
    );
    await expect(page.getByText('Gredica za pregled')).toHaveCount(0);

    await page
        .getByTestId('farm-notification-notification-unsupported')
        .click();
    await expect(page.getByTestId('opened-target')).toHaveText('none');
    await expect(
        page.getByRole('dialog', { name: 'Vrtna poveznica' }),
    ).toContainText('Stara vrtna poveznica');
    await page.getByRole('button', { name: 'U redu' }).click();
});

test('valid task links win over the bed, invalid dates keep the safe fallback', async () => {
    const { resolveFarmNotificationNavigationTarget } = await import(
        './notificationLinks'
    );
    const target = (actionUrl: string) =>
        resolveFarmNotificationNavigationTarget({
            raisedBedId: 42,
            linkUrl: null,
            actionUrl,
        })?.href;
    expect(
        target(
            'https://farma.gredice.com/schedule?date=2026-07-14#schedule-task-operation-17',
        ),
    ).toBe('/schedule?date=2026-07-14#schedule-task-operation-17');
    expect(target('/schedule?date=2026-02-31#schedule-task-operation-17')).toBe(
        '/raised-beds/42',
    );
    expect(
        target(
            'https://example.com/schedule?date=2026-07-14#schedule-task-operation-17',
        ),
    ).toBe('/raised-beds/42');
});

test('notification controls fit beside the title and leave room for the read target', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await mount(
        <div className="dark bg-background text-foreground">
            <FarmPage>
                <FarmNotificationListHarness />
            </FarmPage>
        </div>,
    );
    const heading = page.getByRole('heading', { name: 'Obavijesti', level: 1 });
    const picker = page.getByRole('button', { name: /Prikaz obavijesti/ });
    const settings = page.getByRole('link', { name: 'Postavke obavijesti' });
    await expect(settings).toHaveAttribute('href', '/settings#obavijesti');
    await expect(heading).toBeVisible();
    const read = page.getByRole('button', {
        name: 'Označi obavijest "Nova radnja" kao pročitanu',
    });
    for (const width of [320, 768]) {
        await page.setViewportSize({ width, height: 800 });
        const titleBox = await heading.boundingBox();
        const actionsBox = await picker.boundingBox();
        expect(actionsBox?.y).toBeLessThan(
            (titleBox?.y ?? 0) + (titleBox?.height ?? 0),
        );
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await expect(read).toBeVisible();
        const box = await read.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
        const row = page.getByTestId('farm-notification-notification-unread');
        const textRight = await row.evaluate(
            (element) =>
                element.firstElementChild?.getBoundingClientRect().right,
        );
        expect(textRight).toBeLessThanOrEqual(box?.x ?? 0);
    }
});
