import type { Page } from '@playwright/test';
import { StaticSceneCacheEverywhereFixture } from '../../../packages/game/tests/StaticSceneCacheEverywhereFixture';
import { StaticSceneCacheFixture } from '../../../packages/game/tests/StaticSceneCacheFixture';
import { StaticSceneCacheOutlineFixture } from '../../../packages/game/tests/StaticSceneCacheOutlineFixture';
import { expect, test } from './webglComponentTest';

async function drawPond(
    page: Page,
    options: { bed: boolean; marked: boolean; water: boolean },
) {
    await page.waitForFunction(() => window.staticSceneCacheOutline);
    return page.evaluate(
        (given) => window.staticSceneCacheOutline?.drawPond(given),
        options,
    );
}

for (const { bed, name, water } of [
    { bed: true, name: 'live water over a cached pond bed', water: true },
    { bed: true, name: 'a cached pond bed', water: false },
    { bed: false, name: 'live water alone', water: true },
    { bed: false, name: 'the sky', water: false },
]) {
    test(`a cached island ends as smoothly as a live one before ${name}`, async ({
        mount,
        page,
    }) => {
        await mount(<StaticSceneCacheOutlineFixture />);

        const drawn = await drawPond(page, { bed, marked: true, water });
        // The outline mixes the island, its bright edge and what lies behind.
        expect(drawn?.colors).toBeGreaterThan(8);
        expect(drawn?.largestDifference).toBeLessThanOrEqual(3);
    });
}

test('without marked samples, the pond bed shows around the island', async ({
    mount,
    page,
}) => {
    await mount(<StaticSceneCacheOutlineFixture />);

    const drawn = await drawPond(page, {
        bed: true,
        marked: false,
        water: true,
    });
    expect(drawn?.wrongPixels).toBeGreaterThan(30);
});

for (const under of ['animal', 'prop'] as const) {
    test(`the shadow under ${under === 'animal' ? 'an animal' : 'a prop'} stays whole on cached ground far away`, async ({
        mount,
        page,
    }) => {
        await mount(<StaticSceneCacheOutlineFixture />);
        await page.waitForFunction(() => window.staticSceneCacheOutline);

        const drawn = await page.evaluate(
            (given) => window.staticSceneCacheOutline?.drawShadow(given),
            under,
        );
        expect(drawn?.colors).toBeGreaterThan(8);
        expect(drawn?.largestDifference).toBeLessThanOrEqual(8);
    });
}

/** The frames so far, once `count` of them have measured a live draw. */
async function readFramesWithProbes(page: Page, count: number) {
    await page.waitForFunction(
        (wanted) =>
            (window.staticSceneCacheFrames ?? []).filter(
                ({ action }) => action === 'probe',
            ).length >= wanted,
        count,
    );
    const frames = await page.evaluate(
        () => window.staticSceneCacheFrames ?? [],
    );
    return frames.slice(frames.findIndex(({ action }) => action !== 'live'));
}

/** Safari, Firefox and many phones cannot ask the GPU how long it took. */
function hideTimerQueries(page: Page) {
    return page.evaluate(() => {
        const context = WebGL2RenderingContext.prototype;
        const getExtension: (name: string) => unknown = context.getExtension;
        Object.assign(context, {
            getExtension(name: string) {
                return name === 'EXT_disjoint_timer_query_webgl2'
                    ? null
                    : getExtension.call(this, name);
            },
        });
        window.staticSceneCacheWithoutTimer = true;
    });
}

for (const waits of [false, true]) {
    test(`a garden drawn from the cache looks live and never flickers${waits ? ' without timer queries' : ''}`, async ({
        mount,
        page,
    }) => {
        if (waits) await hideTimerQueries(page);
        const scene = await mount(
            <StaticSceneCacheEverywhereFixture
                allowed={waits}
                contentKey="green"
            />,
        );
        await page.waitForFunction(
            () =>
                window.__grediceGameProfile
                    ?.staticOpaqueSceneCacheBenefitStatus === 'enabled',
        );
        const frames = await readFramesWithProbes(page, 3);
        // The cache links its passes ahead. Its first draw would wait for them.
        expect(frames[0]).toMatchObject({ action: 'capture', linked: 0 });
        expect(
            Math.max(
                ...frames.map(({ largestDifference }) => largestDifference),
            ),
        ).toBeLessThanOrEqual(3);

        // The cache cannot know of new paint until its key changes. A frame
        // that showed the scene drawn live, to measure it, would turn pink at
        // once.
        await scene.update(
            <StaticSceneCacheEverywhereFixture
                allowed={waits}
                contentKey="green"
                pink
            />,
        );
        const probes = frames.filter(({ action }) => action === 'probe').length;
        const laterFrames = await readFramesWithProbes(page, probes + 2);
        expect(laterFrames.map(({ action }) => action)).not.toContain('live');
        expect(laterFrames.filter(({ changed }) => changed > 0)).toEqual([]);

        await scene.update(
            <StaticSceneCacheEverywhereFixture
                allowed={waits}
                contentKey="pink"
                pink
            />,
        );
        await page.waitForFunction(
            () =>
                (window.staticSceneCacheFrames?.at(-1)?.changed ?? 0) > 10_000,
        );
    });
}

test('without timer queries the garden is drawn live until a flag allows the wait', async ({
    mount,
    page,
}) => {
    await hideTimerQueries(page);
    const scene = await mount(
        <StaticSceneCacheEverywhereFixture
            allowed={false}
            contentKey="green"
        />,
    );
    await page.waitForFunction(
        () => (window.staticSceneCacheFrames?.length ?? 0) >= 60,
    );
    const { actions, reason } = await page.evaluate(() => ({
        actions: window.staticSceneCacheFrames?.map(({ action }) => action),
        reason: window.__grediceGameProfile
            ?.staticOpaqueSceneCacheBenefitReason,
    }));
    expect(new Set(actions)).toEqual(new Set(['live']));
    expect(reason).toBe('gpu-unavailable');

    // The flag can change while the garden stays open. The page waits for each
    // probe, so they come less often than the four frames of a GPU timer.
    await scene.update(
        <StaticSceneCacheEverywhereFixture allowed contentKey="green" />,
    );
    const frames = await readFramesWithProbes(page, 3);
    const probes = frames.flatMap(({ action }, index) =>
        action === 'probe' ? [index] : [],
    );
    const pauses = probes.slice(1).map((at, index) => at - probes[index]);
    expect(Math.min(...pauses)).toBeGreaterThanOrEqual(10);
});

test('a garden on a page that was hidden draws from the cache as before', async ({
    mount,
    page,
}) => {
    const scene = await mount(<StaticSceneCacheFixture contentKey="green" />);
    await readFramesWithProbes(page, 1);

    await scene.update(<StaticSceneCacheFixture contentKey="green" hidden />);
    await page.waitForFunction(() => !window.staticSceneCacheFrames);
    await scene.update(<StaticSceneCacheFixture contentKey="green" />);

    const frames = await readFramesWithProbes(page, 1);
    expect(frames[0]?.action).toBe('capture');
    expect(
        Math.max(...frames.map(({ largestDifference }) => largestDifference)),
    ).toBeLessThanOrEqual(3);
});

test('a restored graphics context gets the cache back without a GL error', async ({
    mount,
    page,
}) => {
    const errors: string[] = [];
    page.on('console', (message) => {
        if (message.text().includes('INVALID_OPERATION'))
            errors.push(message.text());
    });
    await mount(<StaticSceneCacheFixture contentKey="green" />);
    await readFramesWithProbes(page, 1);

    await page.evaluate(async () => {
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
        const restored = nextEvent('webglcontextrestored');
        // Chromium refuses to restore from inside the loss event.
        setTimeout(() => extension.restoreContext(), 100);
        await restored;
        if (window.staticSceneCacheFrames)
            window.staticSceneCacheFrames.length = 0;
    });

    const frames = await readFramesWithProbes(page, 1);
    expect(frames[0]?.action).toBe('capture');
    expect(
        Math.max(...frames.map(({ largestDifference }) => largestDifference)),
    ).toBeLessThanOrEqual(3);
    expect(errors).toEqual([]);
});
