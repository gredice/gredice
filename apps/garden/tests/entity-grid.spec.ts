import { useSwiftShader, webglLaunchOptions } from '../playwright/webgl';
import { expect, test } from './gardenRouteTest';

test.describe.configure({ timeout: useSwiftShader ? 150_000 : 60_000 });

test.use({
    launchOptions: webglLaunchOptions,
    timezoneId: 'Europe/Zagreb',
    // Limit software rasterization while loading the entire grid at night.
    viewport: { width: 480, height: 480 },
});

declare global {
    interface Window {
        __gridHasMesh: (name: string) => boolean;
    }
}

test('the all-blocks sandbox displays ready models while a different model is still in flight', async ({
    page,
}) => {
    // Include night lighting while lamps and the Advent pine stream in.
    await page.clock.setFixedTime(new Date('2026-12-15T00:15:00Z'));
    await page.addInitScript(() => {
        const scenes: {
            getObjectByName(name: string): { isMesh?: boolean } | undefined;
        }[] = [];
        const hook = new EventTarget();
        hook.addEventListener('observe', (event) => {
            if (event instanceof CustomEvent && event.detail?.isScene)
                scenes.push(event.detail);
        });
        Reflect.set(window, '__THREE_DEVTOOLS__', hook);
        window.__gridHasMesh = (name) =>
            scenes.some((scene) => scene.getObjectByName(name)?.isMesh);
    });
    let requests = 0;
    let release = () => {};
    const held = new Promise<void>((resolve) => {
        release = resolve;
    });
    await page.route(
        '**/assets/models/ChestnutRoastingCart.glb*',
        async (route) => {
            requests++;
            await held;
            await route.continue();
        },
    );
    const cart = () =>
        page.evaluate(() => window.__gridHasMesh('ChestnutRoastingCart_Cart'));
    const canvas = page.locator('canvas[data-garden-scene-lifecycle]').first();
    try {
        await page.goto('/debug/entities', {
            waitUntil: 'domcontentloaded',
        });
        await expect.poll(() => requests, { timeout: 25_000 }).toBe(1);
        await expect
            .poll(
                () =>
                    page.evaluate(() =>
                        window.__gridHasMesh('PumpkinLanternSmile_Body'),
                    ),
                { timeout: 15_000 },
            )
            .toBe(true);
        expect(await cart()).toBe(false);
        await expect(canvas).toHaveAttribute(
            'data-garden-scene-lifecycle',
            'loading',
        );
    } finally {
        release();
    }
    await expect.poll(cart, { timeout: 15_000 }).toBe(true);
    await expect(canvas).toHaveAttribute(
        'data-garden-scene-lifecycle',
        'interaction-ready',
        { timeout: useSwiftShader ? 90_000 : 30_000 },
    );
    expect(requests).toBe(1);
});
