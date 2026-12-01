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

    // A larger screen brings it back to full size in the middle.
    const desktop = { height: 800, width: 1280 };
    await page.setViewportSize(desktop);
    await expect
        .poll(async () => (await readRaisedBedCloseupFrame(page)).scale)
        .toBe(1);
    expect(await expectBedUnderFields(page, desktop)).toBe(1);
});
