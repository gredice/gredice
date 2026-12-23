import type { Page } from '@playwright/test';
import { GrassPatchFieldsFixture } from '../../../packages/game/tests/GrassPatchFieldsFixture';
import { expect, test } from './webglComponentTest';

const textureReady = (page: Page) =>
    page.evaluate(() => window.grassPatchFields?.ready() ?? false);
/** The patches must show, and the texture must draw them in the same places. */
async function expectSamePattern(page: Page) {
    const result = await page.evaluate(() =>
        window.grassPatchFields?.compare(),
    );
    expect(result?.contrast).toBeGreaterThan(10);
    expect(result?.largest).toBeLessThanOrEqual(6);
    expect(result?.visibleShare).toBeLessThan(0.001);
    // Without the texture the lawn still looks right, and costs twice as much.
    expect(result?.topReadsTexture).toBe(true);
    expect(result?.edgeReadsTexture).toBe(true);
}

for (const [name, view] of [
    ['past the square it covers', { zoom: 14 }],
    [
        'close up, where light and dark patches meet',
        { x: 9, z: -11, zoom: 160 },
    ],
] as const) {
    test(`the lawn texture draws the pattern it replaces: ${name}`, async ({
        mount,
        page,
    }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });

        await mount(<GrassPatchFieldsFixture {...view} />);
        await expect.poll(() => textureReady(page)).toBe(true);

        await expectSamePattern(page);
        expect(errors).toEqual([]);
    });
}

test('a restored graphics context draws the lawn texture again', async ({
    mount,
    page,
}) => {
    await mount(<GrassPatchFieldsFixture zoom={14} />);
    await expect.poll(() => textureReady(page)).toBe(true);

    const readyWhileLost = await page.evaluate(async () => {
        const canvas = document.querySelector('canvas');
        const extension = canvas
            ?.getContext('webgl2')
            ?.getExtension('WEBGL_lose_context');
        if (!canvas || !extension) throw new Error('WebGL 2 required');
        const nextEvent = (name: string) =>
            new Promise((resolve) => {
                canvas.addEventListener(name, resolve, { once: true });
            });
        const lost = nextEvent('webglcontextlost');
        extension.loseContext();
        await lost;
        const ready = window.grassPatchFields?.ready();
        const restored = nextEvent('webglcontextrestored');
        // Chromium refuses to restore from inside the loss event.
        setTimeout(() => extension.restoreContext(), 100);
        await restored;
        return ready;
    });

    expect(readyWhileLost).toBe(false);
    await expect.poll(() => textureReady(page)).toBe(true);
    await expectSamePattern(page);
});
