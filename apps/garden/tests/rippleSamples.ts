import { expect } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';

/** What `RainRippleProbe` reports about each rendered frame. */
type RippleSceneSample = {
    calls: number;
    triangles: number;
    frame: number;
    loading: boolean;
    lodFading: boolean;
};

/**
 * A sample of a whole, steady scene (`RainRippleFixture`): no model loading,
 * no geometry compiling and no model LOD crossfade, and the same draw counts
 * on two rendered frames in a row. A draw count read before then can miss a
 * block that is still loading, or count the stand-in a chunk draws while its
 * geometry compiles or the second pass of a crossfade. Software WebGL beside
 * other tests can take seconds a frame.
 */
export async function settledSample<Sample extends RippleSceneSample>(
    page: Page,
    sample: () => Promise<Sample>,
    timeout = 45_000,
) {
    let previous: Sample | undefined;
    let settled: Sample | undefined;
    await expect
        .poll(
            async () => {
                const value = await sample();
                const compiling = await page.evaluate(
                    () =>
                        window.__grediceGameProfile?.chunkCompiler
                            ?.pendingJobs ?? 0,
                );
                const idle =
                    !value.loading && !value.lodFading && compiling === 0;
                if (
                    idle &&
                    previous &&
                    previous.frame !== value.frame &&
                    previous.calls === value.calls &&
                    previous.triangles === value.triangles
                )
                    settled = value;
                previous = idle ? value : undefined;
                return settled !== undefined;
            },
            { message: 'The scene should hold steady draw counts', timeout },
        )
        .toBe(true);
    if (!settled) throw new Error('No settled sample');
    return settled;
}
