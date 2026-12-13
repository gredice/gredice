import sharp from 'sharp';
import { modelLodDebugColors } from '../../../packages/game/src/scene/modelLod/modelLodDebug';
import { ModelLodFixture } from '../../../packages/game/tests/ModelLodFixture';
import { expect, test } from './webglComponentTest';

for (const instanced of [false, true]) {
    test(`a ${instanced ? 'batched' : 'placed'} garden cart fades to cheaper meshes and back when zoom and quality change`, async ({
        mount,
        page,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        const fixture = await mount(
            <ModelLodFixture instanced={instanced} tier="high" zoom={110} />,
        );
        const triangles = async () =>
            Number(await fixture.getAttribute('data-triangles'));
        await expect(fixture).toHaveAttribute('data-stage', 'high-110');
        await expect.poll(triangles).toBeGreaterThan(0);
        const near = await triangles();
        if (instanced)
            await expect(fixture).toHaveAttribute('data-packet-instances', '2');

        // At fixed zoom 110 this cart now falls to medium on Low quality.
        // Its projected diameter used to keep the full model at both presets.
        await fixture.update(
            <ModelLodFixture instanced={instanced} tier="low" zoom={110} />,
        );
        await expect(fixture).toHaveAttribute('data-stage', 'low-110');
        await expect.poll(triangles).toBeLessThan(near);
        // The first cheaper tier starts the worker. High detail alone
        // should not pay the startup cost.
        const workers = await Promise.all(
            page.workers().map((worker) => worker.evaluate(() => self.name)),
        );
        expect(workers).toContain('model-lod');
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
        const medium = await triangles();
        if (instanced) {
            await expect(fixture).toHaveAttribute(
                'data-peak-fading-instances',
                '4',
            );
            await expect(fixture).toHaveAttribute('data-packet-instances', '2');
        }
        expect(medium).toBeGreaterThan(0);
        expect(Number(await fixture.getAttribute('data-peak'))).toBeGreaterThan(
            near,
        );
        expect(
            Number(await fixture.getAttribute('data-minimum')),
        ).toBeGreaterThan(0);

        await fixture.update(
            <ModelLodFixture instanced={instanced} tier="low" zoom={40} />,
        );
        await expect(fixture).toHaveAttribute('data-stage', 'low-40');
        await expect.poll(triangles).toBeLessThan(medium);
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
        const far = await triangles();
        expect(far).toBeGreaterThan(0);
        const canvas = fixture.locator('canvas');
        const screenshot = await canvas.screenshot();
        const { data, info } = await sharp(screenshot)
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
        let visiblePixels = 0;
        for (let i = 0; i < data.length; i += info.channels) {
            if (Math.abs(data[i] - data[0]) > 12) visiblePixels++;
        }
        expect(visiblePixels).toBeGreaterThan(20);

        await fixture.update(
            <ModelLodFixture instanced={instanced} tier="low" zoom={180} />,
        );
        await expect(fixture).toHaveAttribute('data-stage', 'low-180');
        await expect.poll(triangles).toBe(near);
        expect(Number(await fixture.getAttribute('data-peak'))).toBeGreaterThan(
            near,
        );
        expect(
            Number(await fixture.getAttribute('data-minimum')),
        ).toBeGreaterThan(0);
        if (instanced) {
            await expect(fixture).toHaveAttribute(
                'data-peak-fading-instances',
                '4',
            );
            await expect(fixture).toHaveAttribute('data-packet-instances', '2');
            await fixture.update(
                <ModelLodFixture instanced perspective tier="low" zoom={180} />,
            );
            await expect(fixture).toHaveAttribute('data-stage', 'perspective');
            // Same model, scale and chunk; one instance contributes its full
            // mesh and the other its far mesh in the very same camera pass.
            await expect.poll(triangles).toBe((near + far) / 2);
            await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
            await expect(fixture).toHaveAttribute('data-packet-instances', '2');
            expect(await triangles()).toBe((near + far) / 2);
        }
        expect(errors).toEqual([]);
        await testInfo.attach('cart-lod-rendered-triangles', {
            body: JSON.stringify({ near, medium, far }),
            contentType: 'application/json',
        });
    });
}

for (const instanced of [false, true]) {
    test(`a ${instanced ? 'batched' : 'placed'} model restores authored geometry under snow and resumes far LOD after it melts at a fixed camera`, async ({
        mount,
    }) => {
        const renderCart = (snowCoverage: number) => (
            <ModelLodFixture
                instanced={instanced}
                tier="low"
                zoom={24}
                snowCoverage={snowCoverage}
            />
        );
        const fixture = await mount(renderCart(0));
        await expect(fixture).toHaveAttribute('data-cart-lod-levels', '2');
        await expect(fixture).toHaveAttribute('data-snow-instances', '0');

        await fixture.update(renderCart(0.5));
        await expect(fixture).toHaveAttribute('data-snow-instances', '2');
        await expect(fixture).toHaveAttribute('data-cart-lod-levels', '0');
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');

        await fixture.update(renderCart(0));
        await expect(fixture).toHaveAttribute('data-snow-instances', '0');
        await expect(fixture).toHaveAttribute('data-cart-lod-levels', '2');
    });
}

test('whole instanced chunks with different geometry still share a material draw at the far level', async ({
    mount,
}) => {
    const fixture = await mount(
        <ModelLodFixture instanced includeRoaster tier="high" zoom={180} />,
    );
    const triangles = async () =>
        Number(await fixture.getAttribute('data-triangles'));
    // Both cart and roaster use the same material in this fixture.
    await expect.poll(triangles).toBeGreaterThan(0);
    await expect(fixture).toHaveAttribute('data-draw-calls', '1');
    const near = await triangles();
    await fixture.update(
        <ModelLodFixture instanced includeRoaster tier="low" zoom={24} />,
    );
    await expect.poll(triangles).toBeLessThan(near / 2);
    await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
    await expect(fixture).toHaveAttribute('data-draw-calls', '1');
    expect(await triangles()).toBeGreaterThan(0);
});

// Read the visible wire colours from the framebuffer. Antialiased edges may
// differ slightly from the legend, especially on the distant perspective cart.
async function readLodColours(screenshot: Buffer) {
    const { data, info } = await sharp(screenshot)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    const colours = modelLodDebugColors.map((hex) => {
        const rgb = Number.parseInt(hex.slice(1), 16);
        return {
            r: rgb >> 16,
            g: (rgb >> 8) & 255,
            b: rgb & 255,
            count: 0,
            xSum: 0,
        };
    });
    for (let i = 0; i < data.length; i += info.channels) {
        for (const colour of colours) {
            if (
                Math.abs(data[i] - colour.r) <= 16 &&
                Math.abs(data[i + 1] - colour.g) <= 16 &&
                Math.abs(data[i + 2] - colour.b) <= 16
            ) {
                colour.count++;
                colour.xSum += (i / info.channels) % info.width;
            }
        }
    }
    return colours;
}

test('AutumnShrub.Wood compiles one fade mask when breathing wraps a previous LOD fade', async ({
    mount,
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    const fixture = await mount(
        <ModelLodFixture shrubWood tier="high" zoom={180} />,
    );
    const triangles = async () =>
        Number(await fixture.getAttribute('data-triangles'));
    await expect(fixture).toHaveAttribute('data-stage', 'high-180');
    await expect.poll(triangles).toBeGreaterThan(0);
    const near = await triangles();

    await fixture.update(<ModelLodFixture shrubWood tier="low" zoom={16} />);
    await expect(fixture).toHaveAttribute('data-stage', 'low-16');
    await expect(fixture).toHaveAttribute('data-wood-linked', 'true');
    await expect(fixture).toHaveAttribute('data-wood-breathes', 'true');
    await expect(fixture).toHaveAttribute('data-wood-fade-masks', '1');
    await expect.poll(triangles).toBeLessThan(near);
    await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
    expect(await triangles()).toBeGreaterThan(0);
    expect(Number(await fixture.getAttribute('data-peak'))).toBeGreaterThan(
        near,
    );

    await fixture.update(<ModelLodFixture shrubWood tier="high" zoom={180} />);
    await expect(fixture).toHaveAttribute('data-stage', 'high-180');
    await expect.poll(triangles).toBe(near);
    expect(errors).toEqual([]);
});

test('LOD debug colours follow a placed cart through zoom and restore the original surface', async ({
    mount,
}) => {
    const fixture = await mount(
        <ModelLodFixture tier="low" zoom={180} debugVisible={false} />,
    );
    const canvas = fixture.locator('canvas');
    await expect(fixture).toHaveAttribute('data-stage', 'low-180');
    await expect
        .poll(async () => Number(await fixture.getAttribute('data-triangles')))
        .toBeGreaterThan(0);
    const original = await canvas.screenshot();

    for (const [level, zoom] of [180, 110, 40].entries()) {
        await fixture.update(
            <ModelLodFixture tier="low" zoom={zoom} debugVisible />,
        );
        await expect(fixture).toHaveAttribute('data-stage', `low-${zoom}`);
        await expect
            .poll(async () => {
                const colours = await readLodColours(await canvas.screenshot());
                return colours[level].count;
            })
            .toBeGreaterThan(12);
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
    }

    await fixture.update(
        <ModelLodFixture tier="low" zoom={180} debugVisible={false} />,
    );
    await expect
        .poll(async () => original.equals(await canvas.screenshot()))
        .toBe(true);
});

test('LOD debug shows distinct near and far copies in the same instanced chunk', async ({
    mount,
}) => {
    const fixture = await mount(
        <ModelLodFixture
            tier="low"
            zoom={180}
            instanced
            perspective
            debugVisible
        />,
    );
    const canvas = fixture.locator('canvas');
    await expect(fixture).toHaveAttribute('data-stage', 'perspective');
    await expect(async () => {
        const [full, , far] = await readLodColours(await canvas.screenshot());
        expect(full.count, 'near cart wire pixels').toBeGreaterThan(30);
        expect(far.count, 'far cart wire pixels').toBeGreaterThan(10);
        // The near cart is to the right of the far cart in this camera.
        expect(full.xSum / full.count).toBeGreaterThan(
            far.xSum / far.count + 25,
        );
    }).toPass({ timeout: 5000 });
    await expect(fixture).toHaveAttribute('data-fading-meshes', '0');

    await fixture.update(
        <ModelLodFixture
            tier="low"
            zoom={180}
            instanced
            perspective
            debugVisible={false}
        />,
    );
    await expect
        .poll(async () => {
            const [full, , far] = await readLodColours(
                await canvas.screenshot(),
            );
            return full.count + far.count;
        })
        .toBe(0);
});

for (const instanced of [false, true]) {
    test(`a brief zoom reversal preserves the displayed ${instanced ? 'batched' : 'placed'} cart until a tier change settles`, async ({
        mount,
        page,
    }) => {
        await page.clock.install();
        const render = (zoom: number) => (
            <ModelLodFixture instanced={instanced} tier="low" zoom={zoom} />
        );
        const fixture = await mount(render(24));
        await expect(fixture).toHaveAttribute('data-cart-lod-levels', '2');
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
        await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
        await page.clock.runFor(250);
        const far = await fixture.getAttribute('data-triangles');
        expect(Number(far)).toBeGreaterThan(0);

        await fixture.update(render(180));
        await page.clock.runFor(64);
        await expect(fixture).toHaveAttribute('data-stage', 'low-180');
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
        await expect(fixture).toHaveAttribute('data-cart-lod-levels', '2');

        await fixture.update(render(24));
        await page.clock.runFor(600);
        await expect(fixture).toHaveAttribute('data-stage', 'low-24');
        await expect(fixture).toHaveAttribute('data-peak', String(far));
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');

        // With no further input the scene deadline must wake the idle root.
        await fixture.update(render(180));
        await page.clock.runFor(800);
        await expect(fixture).toHaveAttribute('data-cart-lod-levels', '0');
        await expect(fixture).toHaveAttribute('data-fading-meshes', '0');
        expect(
            Number(await fixture.getAttribute('data-triangles')),
        ).toBeGreaterThan(Number(far));
    });
}
