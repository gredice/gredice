import {
    gardenPreviewHeight,
    gardenPreviewMaxSizeBytes,
    gardenPreviewWidth,
} from '@gredice/js/gardenPreviews';
import { getLocalSandboxBlockData } from '../../../packages/game/src/localSandboxBlockData';
import { GardenPreviewCaptureStory } from './GardenPreviewCaptureStory';
import { expect, test } from './webglComponentTest';

const capturePlantVisual = {
    id: 337,
    name: 'Rajčica saint pierre',
    plantName: 'Rajčica',
    latinName: 'Solanum lycopersicum',
    germinationWindowMax: 14,
    growthWindowMax: 70,
    seedingDistance: 40,
};

const captureOperations = [
    {
        id: 701,
        attributes: {
            application: 'raisedBedFull',
            internal: false,
            visualReward: 'harvest',
        },
        information: {
            description: 'Berba cijele gredice.',
            instructions: '',
            label: 'Berba gredice',
            name: 'raisedBedHarvest',
            shortDescription: 'Berba cijele gredice.',
        },
        slug: 'raised-bed-harvest',
    },
];

test('captures the real offscreen 3D garden as one nonblank 2400x1260 WebP', async ({
    mount,
    page,
}, testInfo) => {
    const nativeWebGpu = testInfo.project.name === 'chromium-webgpu';
    test.setTimeout(90_000);
    const blockData = getLocalSandboxBlockData();
    const authenticatedViewerRequests: string[] = [];
    const browserErrors: string[] = [];
    const apiRequests: string[] = [];
    const plantVisualRequests: (string | null)[] = [];
    const apiResponses: string[] = [];

    page.on('console', (message) => {
        if (message.type() === 'error' && browserErrors.length < 20) {
            browserErrors.push(message.text());
        }
    });
    page.on('pageerror', (error) => {
        if (browserErrors.length < 20) {
            browserErrors.push(error.message);
        }
    });
    page.on('request', (request) => {
        const url = request.url();
        if (url.includes('/api/gredice/')) {
            apiRequests.push(new URL(url).pathname);
        }
    });
    page.on('response', (response) => {
        const url = response.url();
        if (url.includes('/api/gredice/')) {
            apiResponses.push(
                `${response.status().toString()} ${new URL(url).pathname}`,
            );
        }
    });

    const webgl = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        const context =
            canvas.getContext('webgl2') ?? canvas.getContext('webgl');
        if (!context) {
            return { available: false };
        }

        const rendererInfo = context.getExtension('WEBGL_debug_renderer_info');
        return {
            available: true,
            renderer: rendererInfo
                ? String(
                      context.getParameter(
                          rendererInfo.UNMASKED_RENDERER_WEBGL,
                      ),
                  )
                : 'masked',
            version: String(context.getParameter(context.VERSION)),
        };
    });
    expect(webgl.available, JSON.stringify(webgl)).toBe(true);

    await page.route(
        '**/api/gredice/api/directories/entities/**',
        async (route) => {
            const pathname = new URL(route.request().url()).pathname;
            const response = pathname.endsWith('/block')
                ? blockData
                : pathname.endsWith('/operation')
                  ? captureOperations
                  : null;

            if (!response) {
                await route.abort('failed');
                return;
            }

            await route.fulfill({
                json: { items: response, nextCursor: null },
            });
        },
    );
    await page.route(
        '**/api/gredice/api/data/plant-sort-visuals?**',
        (route) => {
            plantVisualRequests.push(
                new URL(route.request().url()).searchParams.get('ids'),
            );
            return route.fulfill({ json: [capturePlantVisual] });
        },
    );
    await page.route('**/api/gredice/api/data/weather/now**', (route) =>
        route.fulfill({
            json: {
                cloudy: 0,
                foggy: 0,
                measuredTemperature: 22,
                rain: 0,
                rainy: 0,
                snowAccumulation: 0,
                symbol: 'clear-day',
                temperature: 22,
                windDirection: 0,
                windSpeed: 0,
            },
        }),
    );
    await page.route('**/api/gredice/api/users/current', (route) =>
        route.fulfill({
            json: {
                birthdayLastRewardAt: null,
                birthdayLastUpdatedAt: null,
                createdAt: '2026-01-01T00:00:00.000Z',
                displayName: 'Capture Test',
                id: 'capture-test-user',
                whatsNewLastSeenAt: null,
            },
        }),
    );
    await page.route(
        /\/api\/gredice\/api\/(?:delivery\/requests|gardens\/(?:8001|selected)\/operations)/,
        (route) => {
            authenticatedViewerRequests.push(route.request().url());
            return route.fulfill({
                json: { error: 'Unauthorized' },
                status: 401,
            });
        },
    );
    await page.route('**/api/gredice/api/shopping-cart', (route) =>
        route.fulfill({
            json: {
                hasDeliverableItems: false,
                id: 'capture-test-cart',
                items: [],
                total: 0,
                totalSunflowers: 0,
            },
        }),
    );

    await mount(<GardenPreviewCaptureStory nativeWebGpu={nativeWebGpu} />);

    const resultOutput = page.getByTestId('garden-preview-capture-result');
    const captureScene = page.locator(
        '[data-public-garden-capture-blocks-ready]',
    );
    if (nativeWebGpu) {
        await expect(captureScene.locator('canvas')).toHaveAttribute(
            'data-garden-native-renderer',
            'webgpu',
        );
    }
    try {
        await expect
            .poll(
                async () => {
                    const result = JSON.parse(
                        (await resultOutput.textContent()) ?? '{}',
                    );
                    return result.status;
                },
                { timeout: 80_000 },
            )
            .toMatch(/^(?:captured|error)$/);
    } catch (error) {
        const diagnostics = {
            apiRequests,
            apiResponses,
            browserErrors,
            canvasCount: await page.locator('canvas').count(),
            readiness:
                (await captureScene.count()) === 0
                    ? null
                    : {
                          blocks: await captureScene.getAttribute(
                              'data-public-garden-capture-blocks-ready',
                          ),
                          cache: await captureScene.getAttribute(
                              'data-public-garden-capture-cache-ready',
                          ),
                          fetching: await captureScene.getAttribute(
                              'data-public-garden-capture-fetching',
                          ),
                          plants: await captureScene.getAttribute(
                              'data-public-garden-capture-plants-ready',
                          ),
                      },
            webgl,
        };
        throw new Error(
            `Garden preview capture did not reach a terminal state. Diagnostics: ${JSON.stringify(diagnostics)}`,
            { cause: error },
        );
    }

    const result = JSON.parse((await resultOutput.textContent()) ?? '{}');
    expect(result.status, result.error).toBe('captured');
    expect(result).toMatchObject({
        count: 1,
        height: gardenPreviewHeight,
        status: 'captured',
        type: 'image/webp',
        width: gardenPreviewWidth,
    });
    expect(result.error).toBeUndefined();
    expect(result.size).toBeGreaterThan(1_000);
    expect(result.size).toBeLessThanOrEqual(gardenPreviewMaxSizeBytes);
    expect(result.nonTransparentPixels).toBe(60 * 32);
    expect(result.uniqueColorCount).toBeGreaterThan(16);
    expect(result.activeRootMounted).toBe(true);
    expect(result.activeRootSubmittedFrameCount).toBeGreaterThan(5);
    expect(result.captureAfterRenderPassCount).toBeGreaterThan(0);
    expect(result.captureFrameReceiptCount).toBe(
        result.captureAfterRenderPassCount,
    );
    expect(await page.locator('canvas').count()).toBe(2);

    await page.waitForTimeout(1_000);
    expect(authenticatedViewerRequests).toEqual([]);
    expect(plantVisualRequests).toEqual([String(capturePlantVisual.id)]);
    expect(apiRequests).not.toContain(
        '/api/gredice/api/directories/entities/plantSort',
    );
    // The neighbouring spring root keeps its own cadence after capture; poll
    // so software-rendered CI runners have time to submit its next frames.
    await expect
        .poll(
            async () =>
                JSON.parse((await resultOutput.textContent()) ?? '{}')
                    .activeRootSubmittedFrameCount,
            { timeout: 15_000 },
        )
        .toBeGreaterThan(result.activeRootSubmittedFrameCount + 5);
    const settledResult = JSON.parse(
        (await resultOutput.textContent()) ?? '{}',
    );
    expect(settledResult.count).toBe(1);
    expect(settledResult.captureAfterRenderPassCount).toBe(
        result.captureAfterRenderPassCount,
    );
    expect(settledResult.captureFrameReceiptCount).toBe(
        result.captureFrameReceiptCount,
    );
    expect(browserErrors).toEqual([]);
});
