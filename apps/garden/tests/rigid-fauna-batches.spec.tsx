import sharp from 'sharp';
import { RigidFaunaBatchFixture } from '../../../packages/game/tests/RigidFaunaBatchFixture';
import { expect, test } from './webglComponentTest';

const qualities: NonNullable<
    Parameters<typeof RigidFaunaBatchFixture>[0]['quality']
>[] = ['low', 'medium', 'high', 'auto', 'auto-constrained'];

function readReceipt(raw: string | null) {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (
        !value ||
        typeof value !== 'object' ||
        !('calls' in value) ||
        typeof value.calls !== 'number' ||
        !('triangles' in value) ||
        typeof value.triangles !== 'number' ||
        !('batchCount' in value) ||
        typeof value.batchCount !== 'number' ||
        !('shadowCount' in value) ||
        typeof value.shadowCount !== 'number'
    )
        throw new Error('Missing submitted rigid fauna receipt');
    return {
        calls: value.calls,
        triangles: value.triangles,
        batchCount: value.batchCount,
        shadowCount: value.shadowCount,
    };
}

for (const quality of qualities) {
    test(`${quality} rigid fauna preserves authored pixels through articulated poses`, async ({
        mount,
        page,
    }, testInfo) => {
        test.setTimeout(60_000);
        const nativeWebGpu = testInfo.project.name === 'chromium-webgpu';
        // On native WebGPU compare with the existing bee and ladybug batches
        // held constant to isolate the new bird and butterfly draws.
        const baseline = nativeWebGpu ? 'existing' : 'none';
        const errors: string[] = [];
        page.on('console', (message) => {
            if (
                /GPUValidationError|invalid shader|TSL:|not compatible/i.test(
                    message.text(),
                )
            ) {
                errors.push(message.text());
            }
        });
        page.on('pageerror', (error) => errors.push(error.message));
        // Playwright's Vite server serves the checked-in Garden models.
        const component = await mount(
            <RigidFaunaBatchFixture
                appBaseUrl=""
                nativeWebGpu={nativeWebGpu}
                batch={baseline}
                quality={quality}
            />,
        );
        if (nativeWebGpu) {
            await expect(component.locator('canvas')).toHaveAttribute(
                'data-garden-native-renderer',
                'webgpu',
            );
        }
        for (const { pose, night, saved } of [
            // 97 parts become 5 skins: one per animal and one for the
            // butterfly's unshadowed wings. The later butterflies already
            // hide two wing markings.
            { pose: 0, night: false, saved: 92 },
            { pose: 1, night: false, saved: 90 },
            { pose: 2, night: true, saved: 90 },
        ]) {
            await component.update(
                <RigidFaunaBatchFixture
                    appBaseUrl=""
                    nativeWebGpu={nativeWebGpu}
                    batch={baseline}
                    quality={quality}
                    pose={pose}
                    night={night}
                />,
            );
            const receipt = component.getByTestId('rigid-receipt');
            await expect(receipt).toHaveAttribute(
                'data-ready',
                `${baseline}:${pose}:${quality}:${night}`,
            );
            const original = await component.locator('canvas').screenshot();
            const before = readReceipt(
                await receipt.getAttribute('data-result'),
            );
            await component.update(
                <RigidFaunaBatchFixture
                    appBaseUrl=""
                    nativeWebGpu={nativeWebGpu}
                    batch="all"
                    quality={quality}
                    pose={pose}
                    night={night}
                />,
            );
            await expect(receipt).toHaveAttribute(
                'data-ready',
                `all:${pose}:${quality}:${night}`,
            );
            const compiled = await component.locator('canvas').screenshot();
            const after = readReceipt(
                await receipt.getAttribute('data-result'),
            );
            expect(before.batchCount).toBe(nativeWebGpu ? 8 : 0);
            expect(after.batchCount).toBe(nativeWebGpu ? 14 : 5);
            // On WebGPU the bird saves 1 draw and the butterfly 9.
            expect(before.calls - after.calls).toBe(nativeWebGpu ? 10 : saved);
            expect(after.triangles).toBe(before.triangles);
            expect(after.shadowCount).toBe(before.shadowCount);
            // Every tier draws actor contact shadows, low included (GAME_ART.md
            // "Lighting and rendering"; Scene.tsx enables the provider).
            expect(after.shadowCount).toBe(4);
            const a = await sharp(original).ensureAlpha().raw().toBuffer();
            const b = await sharp(compiled).ensureAlpha().raw().toBuffer();
            expect(b.length).toBe(a.length);
            let changed = 0;
            let moved = 0;
            for (let i = 0; i < a.length; i += 4) {
                let difference = 0;
                for (let channel = 0; channel < 3; channel++)
                    difference = Math.max(
                        difference,
                        Math.abs(a[i + channel] - b[i + channel]),
                    );
                if (difference > 3) changed++;
                if (difference > 8) moved++;
            }
            await testInfo.attach(`${quality}-${pose}-${baseline}.png`, {
                body: original,
                contentType: 'image/png',
            });
            await testInfo.attach(`${quality}-${pose}-batched.png`, {
                body: compiled,
                contentType: 'image/png',
            });
            expect(changed / (a.length / 4)).toBeLessThan(0.001);
            // A skin rounds its vertices differently, so the line where two
            // parts cross can move by a pixel.
            expect(moved).toBeLessThanOrEqual(nativeWebGpu ? 0 : 4);
            expect(errors).toEqual([]);
        }
    });
}
