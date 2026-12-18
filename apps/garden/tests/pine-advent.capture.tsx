import { PineAdventReviewFixture } from '../../../packages/game/tests/PineAdventReviewFixture';
import { expect, test } from './webglComponentTest';

// Review captures of the Advent pine: close up and at garden zoom, by day
// and at night, at different days of Advent and turned about. Run with
// `pnpm --filter garden exec playwright test --config
// playwright.pine-advent.config.ts`; PINE_OUT names the folder to write to.
const shots = [
    { id: 'close-day', light: 'day', layout: 'single', zoom: 300, days: 24 },
    {
        id: 'close-night',
        light: 'night',
        layout: 'single',
        zoom: 300,
        days: 24,
    },
    { id: 'garden-day', light: 'day', layout: 'scene', zoom: 110, days: 24 },
    {
        id: 'garden-night',
        light: 'night',
        layout: 'scene',
        zoom: 110,
        days: 24,
    },
    { id: 'half-day', light: 'day', layout: 'single', zoom: 300, days: 10 },
    { id: 'first-day', light: 'day', layout: 'single', zoom: 300, days: 2 },
    {
        id: 'bare-day',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        snowCm: 0,
    },
    {
        id: 'dusting-day',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        snowCm: 5,
    },
    {
        id: 'deep-day',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        snowCm: 16,
    },
    // No leaf sticks out through the snow at any turn of the tree.
    {
        id: 'close-day-turned-1',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        quarter: 1,
    },
    {
        id: 'close-day-turned-2',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        quarter: 2,
    },
    {
        id: 'close-day-turned-3',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        quarter: 3,
    },
    // Lower quality tiers draw the pine with fewer, larger leaf sprays.
    {
        id: 'close-day-low',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        tier: 'low',
    },
    {
        id: 'close-day-medium',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 24,
        tier: 'medium',
    },
    // The first baubles and lights face the camera however the tree and
    // the garden are turned.
    {
        id: 'first-day-tree-turned',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 2,
        quarter: 2,
    },
    {
        id: 'first-day-view-turned',
        light: 'day',
        layout: 'single',
        zoom: 300,
        days: 2,
        view: 1,
    },
    {
        id: 'garden-day-view-turned',
        light: 'day',
        layout: 'scene',
        zoom: 110,
        days: 6,
        quarter: 1,
        view: 2,
    },
] as const satisfies readonly {
    id: string;
    light: 'day' | 'night';
    layout: 'single' | 'scene';
    zoom: number;
    days: number;
    snowCm?: number;
    quarter?: number;
    view?: number;
    tier?: 'low' | 'medium';
}[];

const only = process.env.PINE_SHOTS?.split(',');
const label = process.env.PINE_LABEL ?? 'pine-advent';
// The tree details flag: the pine is dressed the same with it off.
const modes = (process.env.PINE_DETAILS ?? 'on').split(',');

for (const shot of shots) {
    if (only && !only.includes(shot.id)) continue;
    for (const mode of modes) {
        test(`${shot.id} details ${mode}`, async ({ page, mount }, info) => {
            const errors: string[] = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.setViewportSize({ width: 760, height: 760 });
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const fixture = await mount(
                <PineAdventReviewFixture
                    light={shot.light}
                    layout={shot.layout}
                    zoom={shot.zoom}
                    days={shot.days}
                    snowCm={'snowCm' in shot ? shot.snowCm : undefined}
                    quarter={'quarter' in shot ? shot.quarter : undefined}
                    view={'view' in shot ? shot.view : undefined}
                    tier={'tier' in shot ? shot.tier : undefined}
                    details={mode === 'on'}
                    targetY={shot.layout === 'single' ? 1.75 : 1.2}
                />,
            );
            await expect(fixture).toHaveAttribute('data-ready', 'true');
            await page.waitForTimeout(400);
            await fixture.locator('canvas').screenshot({
                path: `${process.env.PINE_OUT ?? info.outputDir}/${label}-${shot.id}-${mode}.png`,
            });
            expect(errors).toEqual([]);
        });
    }
}
