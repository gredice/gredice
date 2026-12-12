import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';
import { GardenEffectsFixture } from '../../../packages/game/tests/GardenEffectsFixture';
import { SolarEclipseVisualFixture } from './SolarEclipseVisualFixture';
import { expect, test } from './webglComponentTest';

test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
        testInfo.project.name !== 'chromium-webgpu',
        'Requires a native WebGPU adapter',
    );
    await page.evaluate(() =>
        window.history.replaceState({}, '', '/debug/profile/game'),
    );
});

function rendererErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (
            message.type() === 'error' ||
            /GPUValidationError|invalid shader|TSL:|not compatible/i.test(
                message.text(),
            )
        )
            errors.push(message.text());
    });
    return errors;
}

async function auditNative(canvas: Locator) {
    await expect(canvas).toHaveAttribute(
        'data-garden-native-renderer',
        'webgpu',
    );
    const unsupported = await canvas.evaluate((element) => {
        let result: unknown;
        element.addEventListener(
            'gredice:game-profile-webgpu-audit-result',
            (event) => {
                if (event instanceof CustomEvent)
                    result = event.detail.unsupported;
            },
            { once: true },
        );
        element.dispatchEvent(new Event('gredice:game-profile-webgpu-audit'));
        return result;
    });
    expect(unsupported).toEqual({});
}

// Count foreground pixels against the #212a38 fixture background.
function changedPixels(data: Buffer) {
    let count = 0;
    for (let i = 0; i < data.length; i += 3) {
        if (
            Math.abs(data[i] - 33) +
                Math.abs(data[i + 1] - 42) +
                Math.abs(data[i + 2] - 56) >
            12
        )
            count++;
    }
    return count;
}

function readRgb(canvas: Locator) {
    return canvas
        .screenshot()
        .then((png) => sharp(png).removeAlpha().raw().toBuffer());
}

for (const effect of ['vapour', 'sky', 'mulch', 'sprite', 'eclipse'] as const) {
    test(`matches ${effect} on native WebGPU`, async ({
        mount,
        page,
    }, testInfo) => {
        const errors = rendererErrors(page);
        if (effect === 'sprite') {
            await page.route(
                '**/assets/sprites/decorations/ground-cover-v2.atlas.*',
                (route) =>
                    route.fulfill({
                        path: path.resolve(
                            'public',
                            new URL(route.request().url()).pathname.slice(1),
                        ),
                    }),
            );
        }
        const captures: Buffer[] = [];
        for (const native of [false, true]) {
            const fixture = await mount(
                effect === 'eclipse' ? (
                    <SolarEclipseVisualFixture
                        nativeWebGpu={native}
                        lightingProbe
                        time="2030-06-01T05:10:24.000Z"
                    />
                ) : (
                    <GardenEffectsFixture native={native} effect={effect} />
                ),
            );
            const canvas = page.locator('canvas');
            if (effect === 'eclipse') {
                await expect(fixture).toHaveAttribute(
                    'data-render-ready',
                    'true',
                );
                await expect(fixture).toHaveAttribute(
                    'data-eclipse-obscuration',
                    '0.696',
                );
            } else
                await expect(canvas).toHaveAttribute(
                    'data-effects-ready',
                    'true',
                );
            if (native) await auditNative(canvas);
            const png = await canvas.screenshot({
                path: testInfo.outputPath(
                    `${effect}-${native ? 'webgpu' : 'webgl'}.png`,
                ),
            });
            const data = await sharp(png).removeAlpha().raw().toBuffer();
            captures.push(data);
            expect(errors).toEqual([]);
            if (effect === 'vapour') {
                for (const left of [0, 240]) {
                    const half = await sharp(png)
                        .extract({ left, top: 0, width: 240, height: 320 })
                        .removeAlpha()
                        .raw()
                        .toBuffer();
                    expect(changedPixels(half)).toBeGreaterThan(500);
                }
                await page.emulateMedia({ reducedMotion: 'reduce' });
                await expect
                    .poll(async () => changedPixels(await readRgb(canvas)))
                    .toBe(0);
                await page.emulateMedia({ reducedMotion: 'no-preference' });
            }
            if (effect === 'sky') {
                // A strip outside the trail contains just stars. The full image needs both.
                expect(
                    changedPixels(data.subarray(0, 480 * 60 * 3)),
                ).toBeGreaterThan(50);
                expect(changedPixels(data)).toBeGreaterThan(3000);
                await fixture.update(
                    <GardenEffectsFixture
                        native={native}
                        effect={effect}
                        occluded
                    />,
                );
                await expect
                    .poll(async () => changedPixels(await readRgb(canvas)))
                    .toBe(0);
            }
            if (effect === 'mulch') {
                // Compare the red channel near the outer edge with the tile centre.
                for (const x of [130, 350]) {
                    const center = (160 * 480 + x) * 3;
                    expect(
                        data[center] - data[center - 76 * 3],
                    ).toBeGreaterThan(3);
                }
            }
            if (effect === 'sprite') {
                expect(changedPixels(data)).toBeGreaterThan(1500);
                await fixture.update(
                    <GardenEffectsFixture
                        native={native}
                        effect={effect}
                        time={2}
                    />,
                );
                await expect
                    .poll(async () => {
                        const next = await readRgb(canvas);
                        return next.reduce(
                            (sum, c, i) =>
                                sum + Number(Math.abs(c - data[i]) > 20),
                            0,
                        );
                    })
                    .toBeGreaterThan(500);
            }
            await fixture.unmount();
        }
        const [reference, candidate] = captures;
        expect(candidate.length).toBe(reference.length);
        const mae =
            candidate.reduce(
                (sum, channel, i) => sum + Math.abs(channel - reference[i]),
                0,
            ) / reference.length;
        console.log(effect, 'mean RGB error', mae);
        expect(mae).toBeLessThan(effect === 'eclipse' ? 2 : 0.5);
        expect(errors).toEqual([]);
    });
}

test('animates live Perseids on the native scene clock', async ({
    mount,
    page,
}) => {
    const errors = rendererErrors(page);
    await mount(<GardenEffectsFixture native effect="flight" />);
    const canvas = page.locator('canvas');
    await expect(canvas).toHaveAttribute('data-effects-ready', 'true');
    await auditNative(canvas);
    let first: Buffer | undefined;
    await expect
        .poll(async () => {
            const current = await readRgb(canvas);
            if (changedPixels(current) < 20) return false;
            first ??= current;
            return !current.equals(first);
        })
        .toBe(true);
    expect(errors).toEqual([]);
});

test('keeps the native eclipse background transparent for capture', async ({
    mount,
    page,
}, testInfo) => {
    const errors = rendererErrors(page);
    const fixture = await mount(
        <SolarEclipseVisualFixture
            nativeWebGpu
            noBackground
            lightingProbe
            time="2030-06-01T05:10:24.000Z"
        />,
    );
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    const canvas = page.locator('canvas');
    await auditNative(canvas);
    const frame = await canvas.getAttribute('data-eclipse-frame');
    if (!frame) throw new Error('Missing native eclipse frame');
    const png = Buffer.from(frame.split(',')[1], 'base64');
    await testInfo.attach('transparent-eclipse', {
        body: png,
        contentType: 'image/png',
    });
    const alpha = await sharp(png)
        .ensureAlpha()
        .extractChannel(3)
        .raw()
        .toBuffer();
    expect(alpha.filter((value) => value === 0).length).toBeGreaterThan(
        alpha.length * 0.25,
    );
    expect(alpha.includes(255)).toBe(true);
    expect(errors).toEqual([]);
});
