import { expect, test } from '@playwright/experimental-ct-react';
import type { Locator, Page } from '@playwright/test';
import {
    DriverCurrentDeliveryCommandStory,
    DriverSingleDeliveryCommandStory,
} from './DriverCurrentStopCommandCenterStory';
import '../app/globals.css';

async function checkTouchTargets(container: Locator) {
    const targets = await container
        .locator('button, a[href], textarea, select')
        .evaluateAll((controls) =>
            controls.map((control) => {
                const { x, y, width, height } = control.getBoundingClientRect();
                const name =
                    control.getAttribute('aria-label') ??
                    control.textContent ??
                    control.tagName;
                return { name, x, y, width, height };
            }),
        );
    expect(targets.length).toBeGreaterThan(0);
    for (const [index, target] of targets.entries()) {
        expect(target.width, target.name).toBeGreaterThanOrEqual(44);
        expect(target.height, target.name).toBeGreaterThanOrEqual(44);
        for (const other of targets.slice(index + 1)) {
            const gap = Math.max(
                other.x - target.x - target.width,
                target.x - other.x - other.width,
                other.y - target.y - target.height,
                target.y - other.y - other.height,
            );
            expect(
                gap,
                `${target.name} / ${other.name}`,
            ).toBeGreaterThanOrEqual(8);
        }
    }
    expect(
        await container.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
        ),
    ).toBe(0);
}

// A locator tap would wait for the control to be enabled again. Hit the same
// screen coordinates twice, even if the first tap already changed the UI.
async function doubleTap(page: Page, target: Locator) {
    await expect(target).toBeInViewport({ ratio: 1 });
    const box = await target.boundingBox();
    if (!box) throw new Error('Expected a visible delivery action');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
}

for (const viewport of [
    { width: 320, height: 568 },
    { width: 430, height: 932 },
]) {
    test.describe(`${viewport.width}px delivery touch controls`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true });
        test.beforeEach(async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
        });

        test('keeps actionable harvests and override controls spaced and keyboard accessible', async ({
            mount,
            page,
        }) => {
            await mount(
                <DriverCurrentDeliveryCommandStory arrived withHandoff />,
            );
            const command = page.getByRole('region', {
                name: /skupna dostava/,
            });
            await expect(
                command.getByLabel('Sažetak provjere predaje'),
            ).toContainText('3 ukupno');
            await expect(command.getByRole('listitem')).toHaveCount(3);
            await checkTouchTargets(command);
            const trigger = command.getByRole('button', {
                name: 'Dostavi 3 · dalje',
            });
            await trigger.tap();
            const dialog = page.getByRole('dialog', {
                name: 'Potvrdi dostavu',
            });
            const reason = dialog.getByLabel('Razlog operativne iznimke');
            await reason.focus();
            await expect(reason).toBeFocused();
            await expect(reason).toBeInViewport({ ratio: 1 });
            await checkTouchTargets(dialog);
            await reason.selectOption('workflow-recovery');
            await page.keyboard.press('Escape');
            await expect(trigger).toBeFocused();
            await trigger.press('Enter');
            await expect(reason).toHaveValue('');
            await expect(
                dialog.getByRole('button', {
                    name: 'Potvrdi iznimku i dostavu',
                }),
            ).toBeDisabled();
            await expect(page.getByTestId('delivery-calls')).toHaveText('0');
        });

        test('ten reviewed single deliveries each submit once despite rapid taps', async ({
            mount,
            page,
        }) => {
            for (let attempt = 0; attempt < 10; attempt++) {
                const component = await mount(
                    <DriverSingleDeliveryCommandStory />,
                );
                await doubleTap(
                    page,
                    page.getByRole('button', { name: 'Dostavljeno · dalje' }),
                );
                await expect(
                    page.getByTestId('single-delivery-calls'),
                ).toHaveText('1');
                await expect(page.getByRole('dialog')).toHaveCount(0);
                await component.unmount();
            }
        });

        test('ten bulk overrides each require an explicit reason and submit once despite rapid taps', async ({
            mount,
            page,
        }) => {
            for (let attempt = 0; attempt < 10; attempt++) {
                const component = await mount(
                    <DriverCurrentDeliveryCommandStory arrived withHandoff />,
                );
                await page
                    .getByRole('button', { name: 'Dostavi 3 · dalje' })
                    .tap();
                const dialog = page.getByRole('dialog', {
                    name: 'Potvrdi dostavu',
                });
                const confirm = dialog.getByRole('button', {
                    name: 'Potvrdi iznimku i dostavu',
                });
                await expect(confirm).toBeDisabled();
                await dialog
                    .getByLabel('Razlog operativne iznimke')
                    .selectOption('manual-handoff');
                await expect(confirm).toBeEnabled();
                await doubleTap(page, confirm);
                await expect(page.getByTestId('delivery-calls')).toHaveText(
                    '1',
                );
                await expect(
                    page.getByTestId('current-stop-result'),
                ).toHaveText('delivered::manual-handoff');
                await component.unmount();
            }
        });
    });
}
