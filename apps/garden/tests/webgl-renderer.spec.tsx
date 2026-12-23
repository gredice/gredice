import type { Page } from '@playwright/test';
import { RetainedProgramFixture } from '../../../packages/game/tests/RetainedProgramFixture';
import { ShadowColorTextureFixture } from '../../../packages/game/tests/ShadowColorTextureFixture';
import { expect, snapshotTest, test } from './webglComponentTest';

async function webglRenderer(page: Page) {
    return page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const info = gl?.getExtension('WEBGL_debug_renderer_info');
        if (!gl || !info) throw new Error('WebGL 2 renderer unavailable');
        return String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    });
}

test('functional checks use the local WebGL backend unless software is required', async ({
    page,
}) => {
    const renderer = await webglRenderer(page);
    if (process.env.CI || process.env.GREDICE_TEST_SWIFTSHADER === '1') {
        expect(renderer).toContain('SwiftShader');
    } else if (process.platform === 'darwin') {
        expect(renderer).toContain('Metal');
    }
});

snapshotTest(
    'reference images use SwiftShader even in local runs',
    async ({ page }) => {
        expect(await webglRenderer(page)).toContain('SwiftShader');
    },
);

test('a shadow map with one colour channel draws the same shadow', async ({
    mount,
}) => {
    const fixture = await mount(<ShadowColorTextureFixture />);
    await expect(fixture).not.toBeEmpty();

    const { shadowPixels, ...result } = JSON.parse(
        (await fixture.textContent()) ?? '{}',
    );
    expect(shadowPixels).toBeGreaterThan(100);
    expect(result).toEqual({
        changedPixels: 0,
        colorBits: { original: [8, 8, 8, 8], smaller: [8, 0, 0, 0] },
        error: 0,
    });
});

test('a program outlives the last material that uses it', async ({
    mount,
    page,
}) => {
    const read = () => page.evaluate(() => window.retainedProgram?.());
    const drawn = async () => (await read())?.drawn ?? 0;
    const fixture = await mount(<RetainedProgramFixture visiting />);
    await expect.poll(drawn).toBeGreaterThan(0);
    const programs = (await read())?.programs;
    expect(programs?.length).toBeGreaterThan(0);

    await fixture.update(<RetainedProgramFixture visiting={false} />);
    await expect.poll(async () => (await read())?.disposed).toBe(1);
    const drawnBefore = await drawn();
    await fixture.update(<RetainedProgramFixture visiting />);
    await expect.poll(drawn).toBeGreaterThan(drawnBefore);

    // Three numbers its programs, so a second link would have a new id.
    expect((await read())?.programs).toEqual(programs);
});
