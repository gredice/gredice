import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RaisedBedCloseupSceneFixture } from './RaisedBedCloseupSceneFixture';
import {
    findRaisedBedCloseupLayoutProblems,
    readRaisedBedCloseupBoxes,
    readRaisedBedCloseupFrame,
    routeRaisedBedCloseupRequests,
    waitForRaisedBedCloseup,
} from './raisedBedCloseupTestSupport';
import { drainWebglCanvases } from './webglCapture';
import { expect, test } from './webglComponentTest';

/**
 * Opt-in review capture of the raised-bed close-up over the real scene:
 *
 *     RAISED_BED_CLOSEUP_CAPTURE_DIR=/tmp/closeup pnpm --filter garden exec \
 *         playwright test -c playwright.raised-bed-closeup.config.ts
 *
 * It writes one screenshot per size and a `layout.json` listing what
 * covers what, and is not part of the regression suite.
 */
const outputDirectory =
    process.env.RAISED_BED_CLOSEUP_CAPTURE_DIR ??
    path.join(process.cwd(), 'test-results', 'raised-bed-closeup');

const captures = [
    { bed: 'full', height: 640, name: 'phone-360x640', width: 360 },
    { bed: 'full', height: 667, name: 'phone-375x667', width: 375 },
    { bed: 'full', height: 844, name: 'phone-390x844', width: 390 },
    { bed: 'full', height: 915, name: 'phone-412x915', width: 412 },
    { bed: 'crowded', height: 640, name: 'phone-360x640-crowded', width: 360 },
    { bed: 'crowded', height: 664, name: 'phone-390x664-crowded', width: 390 },
    {
        bed: 'full',
        height: 667,
        name: 'phone-375x667-night',
        night: true,
        width: 375,
    },
    { bed: 'full', height: 1024, name: 'tablet-768x1024', width: 768 },
    { bed: 'full', height: 800, name: 'desktop-1280x800', width: 1280 },
    { bed: 'full', height: 620, name: 'desktop-1280x620', width: 1280 },
] as const;

const layouts: Record<string, unknown> = {};

test.afterAll(() => {
    mkdirSync(outputDirectory, { recursive: true });
    writeFileSync(
        path.join(outputDirectory, 'layout.json'),
        `${JSON.stringify(layouts, null, 2)}\n`,
    );
});

for (const capture of captures) {
    test(`captures the raised-bed close-up at ${capture.name}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({
            height: capture.height,
            width: capture.width,
        });
        await routeRaisedBedCloseupRequests(page);
        await mount(
            <RaisedBedCloseupSceneFixture
                bed={capture.bed}
                night={'night' in capture}
            />,
        );

        const grid = page.locator('[data-raised-bed-field-grid]');
        await expect(grid.locator('[data-field-appearance]')).toHaveCount(18);
        await expect(
            page.locator('[data-raised-bed-title-cluster]'),
        ).toBeVisible();
        await waitForRaisedBedCloseup(page);
        await drainWebglCanvases(page);

        const boxes = await readRaisedBedCloseupBoxes(page);
        layouts[capture.name] = {
            frame: await readRaisedBedCloseupFrame(page),
            problems: findRaisedBedCloseupLayoutProblems(boxes),
            tile: boxes.tiles[0]
                ? {
                      height: boxes.tiles[0].height,
                      width: boxes.tiles[0].width,
                  }
                : null,
        };

        mkdirSync(outputDirectory, { recursive: true });
        await page.screenshot({
            animations: 'disabled',
            path: path.join(outputDirectory, `${capture.name}.png`),
        });
    });
}
