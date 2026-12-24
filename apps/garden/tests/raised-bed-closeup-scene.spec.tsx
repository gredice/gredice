import { HiddenPageFixture } from './HiddenPageFixture';
import { RaisedBedCloseupSceneFixture } from './RaisedBedCloseupSceneFixture';
import {
    readRaisedBedCloseupFrame,
    routeRaisedBedCloseupRequests,
    waitForRaisedBedCloseup,
} from './raisedBedCloseupTestSupport';
import { expect, test } from './webglComponentTest';

/**
 * The fields are HTML drawn over the 3D bed, so the camera has to frame
 * the bed exactly where the HUD draws them, at whatever size fits.
 */
async function expectBedUnderFields(
    page: import('@playwright/test').Page,
    viewport: { height: number; width: number },
) {
    await waitForRaisedBedCloseup(page);
    const gridBox = await page
        .locator('[data-raised-bed-field-grid]')
        .boundingBox();
    expect(gridBox).not.toBeNull();
    const scale = (gridBox?.width ?? 0) / 240;
    const centerX = (gridBox?.x ?? 0) + (gridBox?.width ?? 0) / 2;
    const centerY = (gridBox?.y ?? 0) + (gridBox?.height ?? 0) / 2;

    await expect
        .poll(async () => (await readRaisedBedCloseupFrame(page)).cameraZoom, {
            timeout: 30_000,
        })
        .toBeCloseTo(300 * scale, 0);
    const frame = await readRaisedBedCloseupFrame(page);
    expect(
        Math.abs((frame.bedOffsetX ?? 0) - (centerX - viewport.width / 2)),
    ).toBeLessThanOrEqual(1);
    // The fields sit 1 px above the bed.
    expect(
        Math.abs((frame.bedOffsetY ?? 0) - (centerY + 1 - viewport.height / 2)),
    ).toBeLessThanOrEqual(1);
    return scale;
}

test('the phone HUD measures the bed before mounting its interactive fields', async ({
    mount,
    page,
}) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ height: 640, width: 360 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.install();
    await routeRaisedBedCloseupRequests(page);
    await mount(<RaisedBedCloseupSceneFixture startAtOverview />);
    await expect(page.locator('[data-closeup-camera-zoom]')).toBeAttached();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
    await page.getByTestId('focus-fixture-bed').dispatchEvent('click');
    await page.clock.runFor(250);

    const hud = page.locator('[data-raised-bed-closeup-hud]');
    const fields = hud.locator('[data-field-appearance]');
    await expect(page.locator('[data-closeup-frame-scale]')).toBeAttached();
    await expect(hud.locator('[data-raised-bed-action-bar]')).toBeAttached();
    await expect(hud).toHaveAttribute('inert', '');
    await expect(fields).toHaveCount(0);

    await page.clock.resume();
    await waitForRaisedBedCloseup(page);
    await expect(hud).not.toHaveAttribute('inert', '');
    await expect(fields).toHaveCount(18);
});

test('a cached garden follows the bed link, returns and reopens on the same canvas', async ({
    mount,
    page,
}) => {
    test.setTimeout(120_000);
    const phone = { height: 844, width: 390 };
    await page.setViewportSize(phone);
    await routeRaisedBedCloseupRequests(page);
    await mount(
        <RaisedBedCloseupSceneFixture startAtOverview staticOpaqueSceneCache />,
    );
    const camera = page.locator('[data-closeup-camera-zoom]');
    await expect(camera).toHaveAttribute(
        'data-closeup-camera-active',
        'false',
        {
            timeout: 30_000,
        },
    );
    const overviewZoom = Number(
        await camera.getAttribute('data-closeup-camera-zoom'),
    );
    expect(overviewZoom).toBeGreaterThan(0);
    const canvas = await page.locator('canvas').evaluateHandle((node) => node);
    const fields = page.locator(
        '[data-raised-bed-field-grid] [data-field-appearance]',
    );
    const open = page.getByTestId('focus-fixture-bed');
    await open.dispatchEvent('click');
    await expectBedUnderFields(page, phone);
    await expect(camera).toHaveAttribute('data-closeup-camera-active', 'true');
    await expect(fields).toHaveCount(18);

    await page.getByRole('button', { name: 'Završi uređivanje' }).click();
    await expect(camera).toHaveAttribute(
        'data-closeup-camera-active',
        'false',
        {
            timeout: 30_000,
        },
    );
    await expect(fields).toHaveCount(0);
    await expect
        .poll(async () =>
            Number(await camera.getAttribute('data-closeup-camera-zoom')),
        )
        .toBeCloseTo(overviewZoom, 1);

    await open.dispatchEvent('click');
    await expectBedUnderFields(page, phone);
    await expect(camera).toHaveAttribute('data-closeup-camera-active', 'true');
    await expect(fields).toHaveCount(18);
    expect(
        await canvas.evaluate(
            (node) => node === document.querySelector('canvas'),
        ),
    ).toBe(true);
});

test('the close-up camera keeps the bed under its fields as the screen changes', async ({
    mount,
    page,
}) => {
    test.setTimeout(120_000);
    const phone = { height: 640, width: 360 };
    await page.setViewportSize(phone);
    await routeRaisedBedCloseupRequests(page);
    await mount(<RaisedBedCloseupSceneFixture />);
    await expect(
        page.locator('[data-raised-bed-field-grid] [data-field-appearance]'),
    ).toHaveCount(18);

    // A small phone draws the bed smaller, between its two bars.
    expect(await expectBedUnderFields(page, phone)).toBeLessThan(1);
    // A field's trigger switches between drawer and dialog at the breakpoint.
    // The grid must stay interactive through the whole camera reframe.
    const interrupted = await page.evaluateHandle(() => {
        let lostReadiness = false;
        const observer = new MutationObserver(() => {
            if (
                !document.querySelector(
                    '[data-raised-bed-closeup-hud]:not([inert]) [data-raised-bed-field-grid] [data-field-appearance]',
                )
            ) {
                lostReadiness = true;
            }
        });
        observer.observe(document.body, {
            attributeFilter: ['inert'],
            childList: true,
            subtree: true,
        });
        return () => {
            observer.disconnect();
            return lostReadiness;
        };
    });

    // A larger screen brings it back to full size in the middle.
    const desktop = { height: 800, width: 1280 };
    await page.setViewportSize(desktop);
    await expect
        .poll(async () => (await readRaisedBedCloseupFrame(page)).scale)
        .toBe(1);
    expect(await expectBedUnderFields(page, desktop)).toBe(1);
    expect(await interrupted.evaluate((read) => read())).toBe(false);
    await expect(
        page.locator('[data-raised-bed-field-grid] [data-field-appearance]'),
    ).toHaveCount(18);
});

test('an open bed is still open when a hidden garden is shown again', async ({
    mount,
    page,
}) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ height: 844, width: 390 });
    await routeRaisedBedCloseupRequests(page);
    const garden = (
        <HiddenPageFixture>
            <RaisedBedCloseupSceneFixture />
        </HiddenPageFixture>
    );
    const component = await mount(garden);
    await waitForRaisedBedCloseup(page);
    const camera = component.locator('[data-closeup-camera-zoom]');

    await component.update(
        <HiddenPageFixture hidden>
            <RaisedBedCloseupSceneFixture />
        </HiddenPageFixture>,
    );
    await expect(component.locator('canvas')).toBeHidden();
    await component.update(garden);

    await expect(component.locator('canvas')).toBeVisible();
    // The sky stays plain behind it and its plants keep their detail.
    await expect(camera).toHaveAttribute('data-closeup-camera-active', 'true');
    await expect(camera).toHaveAttribute('data-closeup-camera-settled', 'true');
});
