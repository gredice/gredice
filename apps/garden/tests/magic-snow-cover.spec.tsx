import sharp from 'sharp';
import { MagicSnowCoverFixture } from '../../../packages/game/tests/MagicSnowCoverFixture';
import { SnowSlopeFixture } from '../../../packages/game/tests/SnowSlopeFixture';
import { SnowStepsFixture } from '../../../packages/game/tests/SnowStepsFixture';
import { settleWebglScene } from './webglCapture';
import { expect as baseExpect, test } from './webglComponentTest';

const expect = baseExpect.configure({ timeout: 15_000 });
// The cover eases per rendered frame, which software WebGL on CI renders
// about once a second.
test.setTimeout(150_000);

type Cover = {
    count: number;
    amounts: number[];
    settling: boolean;
    /** Snow overlay meshes in the scene. */
    overlays: number;
    /**
     * How white the grass is half a tile past the patch, about two tiles
     * past it and past the fade: about 0.05 for grass, 0.7 for snow.
     */
    near: number;
    fringe: number;
    beyond: number;
};

for (const tier of ['high', 'low'] as const) {
    test(`the magic snow block covers its patch and fades out past it on ${tier}`, async ({
        mount,
    }) => {
        const fixture = await mount(<MagicSnowCoverFixture tier={tier} />);
        const cover = async (): Promise<Partial<Cover>> =>
            JSON.parse((await fixture.getAttribute('data-cover')) ?? '{}');
        const settled = async () => {
            await expect
                .poll(async () => (await cover()).settling, {
                    timeout: 90_000,
                })
                .toBe(false);
            return cover();
        };

        // One area for the patch of snow, eased in from nothing, with no
        // weather snow at all.
        await expect
            .poll(async () => (await cover()).amounts, { timeout: 90_000 })
            .toEqual([1]);
        const snowed = await settled();
        // Full snow on the grass beside the patch, a see-through dusting
        // two tiles past it, and bare grass past the fade: the cover ends
        // at no line.
        expect(snowed.near).toBeGreaterThan(0.6);
        expect(snowed.fringe).toBeGreaterThan(0.2);
        expect(snowed.fringe).toBeLessThan((snowed.near ?? 0) - 0.1);
        expect(snowed.beyond).toBeLessThan(0.15);
        // What stands in the cover draws snow of its own.
        expect(snowed.overlays).toBeGreaterThan(0);

        // Weather snow and the local cover are one surface: the grass
        // beside the patch stays snowed, and now the far ground is too.
        await fixture.update(<MagicSnowCoverFixture tier={tier} snow={0.7} />);
        await expect
            .poll(async () => (await cover()).beyond, { timeout: 90_000 })
            .toBeGreaterThan(0.6);
        const everywhere = await settled();
        expect(everywhere.near).toBeGreaterThan(0.6);
        expect(everywhere.fringe).toBeGreaterThan(0.6);
        expect(everywhere.overlays).toBeGreaterThan(snowed.overlays ?? 0);

        // Without the magic block and without weather snow, the cover
        // melts away and nothing draws snow any more.
        await fixture.update(
            <MagicSnowCoverFixture tier={tier} magic={false} />,
        );
        await expect
            .poll(async () => (await cover()).count, { timeout: 90_000 })
            .toBe(0);
        // The overlays unmount in the commit after the cover has melted.
        await expect
            .poll(async () => (await cover()).overlays, { timeout: 90_000 })
            .toBe(0);
        await expect
            .poll(async () => (await cover()).near, { timeout: 90_000 })
            .toBeLessThan(0.15);
        const bare = await settled();
        expect(bare.fringe).toBeLessThan(0.15);
        expect(bare.beyond).toBeLessThan(0.15);
    });
}

test('light weather snow stays off the ground of a magic garden below the low tier threshold', async ({
    mount,
}) => {
    const fixture = await mount(
        <MagicSnowCoverFixture tier="low" snow={0.7} />,
    );
    const cover = async (): Promise<Partial<Cover>> =>
        JSON.parse((await fixture.getAttribute('data-cover')) ?? '{}');
    // Deep weather snow lies on the far ground too.
    await expect
        .poll(async () => (await cover()).beyond, { timeout: 90_000 })
        .toBeGreaterThan(0.6);

    // 9 cm of lying snow is under what the low tier draws (10.5 cm), also
    // on grass, whose cover counts one and a half times: the
    // far ground is bare again, as in a garden without the block, while
    // the patch keeps its own cover.
    await fixture.update(<MagicSnowCoverFixture tier="low" snow={0.3} />);
    await expect
        .poll(async () => (await cover()).beyond, { timeout: 90_000 })
        .toBeLessThan(0.15);
    expect((await cover()).near).toBeGreaterThan(0.6);
});

test('lying snow joins flat blocks, ramps and both corners without gaps', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<SnowSlopeFixture />);
    await expect(fixture).toHaveAttribute('data-ready', 'true');
    await settleWebglScene(page);
    const canvas = fixture.locator('canvas');
    const png = await canvas.screenshot({ scale: 'css' });
    // The interior spans the grass crest, both folds and the ramp toe.
    // Deep snow shades these upward faces alike. A gap shows either a
    // dark side wall or the blue background, even along a single pixel.
    const interior = await sharp(png)
        .extract({ left: 306, top: 132, width: 260, height: 248 })
        .removeAlpha()
        .toBuffer();
    const { channels } = await sharp(interior).stats();
    for (const channel of channels) {
        expect(channel.mean).toBeGreaterThan(165);
        expect(channel.max - channel.min).toBeLessThan(9);
    }
});

for (const tier of ['high', 'low'] as const) {
    test(`lying snow runs on over snow steps and the tiles beside them on ${tier}`, async ({
        mount,
        page,
    }) => {
        const fixture = await mount(<SnowStepsFixture tier={tier} />);
        await expect(fixture).toHaveAttribute('data-ready', 'true');
        await settleWebglScene(page);
        const png = await fixture
            .locator('canvas')
            .screenshot({ scale: 'css' });
        // Two flights side by side, their treads, risers and lips, and the
        // snow tiles past them. Bare ice, a floating lip or a layer of
        // another depth shows as a line of another colour.
        const steps = await sharp(png)
            .extract({ left: 410, top: 190, width: 155, height: 240 })
            .removeAlpha()
            .toBuffer();
        const { channels } = await sharp(steps).stats();
        for (const channel of channels) {
            expect(channel.mean).toBeGreaterThan(165);
            expect(channel.max - channel.min).toBeLessThan(9);
        }
    });
}
