import sharp from 'sharp';
import { NativeWebGpuOutlineFixture } from './NativeWebGpuOutlineFixture';
import { expect, test } from './webglComponentTest';

test('draws a cropped outside-only outline on native WebGPU', async ({
    mount,
    page,
}, testInfo) => {
    test.skip(
        testInfo.project.name !== 'chromium-webgpu',
        'Requires a native WebGPU adapter',
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.evaluate(() =>
        window.history.replaceState({}, '', '/debug/profile/game'),
    );
    await mount(<NativeWebGpuOutlineFixture />);
    const canvas = page.locator('canvas');
    await expect(canvas).toHaveAttribute(
        'data-garden-native-renderer',
        'webgpu',
    );
    const before = await sharp(await canvas.screenshot())
        .removeAlpha()
        .raw()
        .toBuffer();
    await page.getByRole('button', { name: 'Toggle outline' }).click();
    await expect
        .poll(
            async () =>
                await page.evaluate(
                    () =>
                        window.__grediceGameProfile
                            ?.hoverOutlineActiveTargetCount,
                ),
        )
        .toBe(1);
    const { data: after, info } = await sharp(await canvas.screenshot())
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    const center =
        (Math.floor(info.height * 0.4) * info.width +
            Math.floor(info.width * 0.59)) *
        3;
    expect(after.subarray(center, center + 3)).toEqual(
        before.subarray(center, center + 3),
    );
    let newBrightPixels = 0;
    for (let channel = 0; channel < after.byteLength; channel += 3) {
        if ((after[channel] ?? 0) > 225 && (before[channel] ?? 0) < 225)
            newBrightPixels++;
    }
    expect(newBrightPixels).toBeGreaterThan(100);
    expect(newBrightPixels).toBeLessThan(12_000);
    expect(errors).toEqual([]);
});
