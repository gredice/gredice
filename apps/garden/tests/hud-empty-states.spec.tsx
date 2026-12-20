import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator } from '@playwright/test';
import { OpenGardenOperationsHudStory } from './GardenOperationsHudStory';
import { settleMotion } from './motionTestSupport';
import { NotificationsCardStory } from './NotificationsCardStory';

/** Measures an empty state, centring against the popover it sits in. */
async function emptyStateMetrics(emptyState: Locator, surfaceSelector: string) {
    return emptyState.evaluate((element, selector) => {
        const surface = element.closest(selector);
        if (!surface) {
            throw new Error('Empty state is outside its popover');
        }
        const box = surface.getBoundingClientRect();
        const icon = element.querySelector('svg');
        const title = element.querySelector('[data-game-empty-state-title]');
        if (!icon || !title) {
            throw new Error('Empty state is missing its icon or title');
        }
        const iconBox = icon.getBoundingClientRect();
        const titleBox = title.getBoundingClientRect();
        const titleStyle = getComputedStyle(title);
        const style = getComputedStyle(element);
        return {
            iconSize: Math.round(iconBox.width),
            // `|| 0` folds -0 into 0; toEqual tells them apart.
            iconOffset:
                Math.round(
                    iconBox.left +
                        iconBox.width / 2 -
                        (box.left + box.width / 2),
                ) || 0,
            titleOffset:
                Math.round(
                    titleBox.left +
                        titleBox.width / 2 -
                        (box.left + box.width / 2),
                ) || 0,
            titleGap: Math.round(titleBox.top - iconBox.bottom),
            fontSize: titleStyle.fontSize,
            fontWeight: titleStyle.fontWeight,
            textAlign: style.textAlign,
            rowGap: style.rowGap,
        };
    }, surfaceSelector);
}

test.describe('HUD empty states', () => {
    test.beforeEach(async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-09-22T08:00:00.000Z'));
    });

    test('notifications popover shows the mailbox artwork without dividers', async ({
        mount,
        page,
    }) => {
        await mount(<NotificationsCardStory />);

        const card = page.getByTestId('notifications-card');
        const emptyState = card.locator('[data-game-empty-state]');
        await expect(emptyState).toHaveCount(1);
        await expect(emptyState).toContainText('Nema novih obavijesti');
        await expect(emptyState).not.toContainText('📪');
        await expect(emptyState.locator('svg[aria-hidden="true"]')).toHaveCount(
            1,
        );
        // Header, list and footer are the only parts; no rules between them.
        await expect(card.locator(':scope > div > *')).toHaveCount(3);
        await expect(
            page.getByRole('button', { name: 'Prikaži sve obavijesti' }),
        ).toBeVisible();
    });

    test('all-read notifications use the same empty state with an action', async ({
        mount,
        page,
    }) => {
        await mount(<NotificationsCardStory state="allRead" />);

        const emptyState = page.locator('[data-game-empty-state]');
        await expect(emptyState).toContainText('Nema nepročitanih obavijesti');
        await expect(
            emptyState.getByRole('button', { name: 'Prikaži sve pročitane' }),
        ).toBeVisible();
    });

    test('notifications and tasks empty states share one layout', async ({
        mount,
        page,
    }) => {
        const notifications = await mount(<NotificationsCardStory />);
        const notificationsEmptyState = page.locator('[data-game-empty-state]');
        await expect(notificationsEmptyState).toBeVisible();
        // An empty state rises in and its icon pops: measure it settled.
        await settleMotion(page.locator('body'));
        const notificationMetrics = await emptyStateMetrics(
            notificationsEmptyState,
            '[data-testid="notifications-card"]',
        );
        await notifications.unmount();

        await mount(<OpenGardenOperationsHudStory emptyOperations />);
        const tasksEmptyState = page.locator('[data-game-empty-state]');
        await expect(tasksEmptyState).toContainText('Nema nedovršenih radnji');
        await expect(
            tasksEmptyState.locator('svg[aria-hidden="true"]'),
        ).toHaveCount(1);
        await settleMotion(page.locator('body'));
        const taskMetrics = await emptyStateMetrics(
            tasksEmptyState,
            '[role="dialog"]',
        );

        expect(taskMetrics).toEqual(notificationMetrics);
        expect(notificationMetrics.iconOffset).toBe(0);
        expect(notificationMetrics.titleOffset).toBe(0);
    });
});
