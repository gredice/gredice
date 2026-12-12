import type { Page } from '@playwright/test';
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
