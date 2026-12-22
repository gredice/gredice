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

// RainRippleFixture uses a procedural water surface and a stool on the
// small water plots. The autumn plots add a tree and shared ground models.
// The squirrel is a separate model, even when its seasonal visit is off.
const requiredModels = { water: 1, autumn: 3, squirrel: 4, mixed: 6 };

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
    plot: keyof typeof requiredModels,
    timeout = 45_000,
) {
    let previous: Sample | undefined;
    let settled: Sample | undefined;
    await expect
        .poll(
            async () => {
                // Loading can finish several frames before the individual
                // Suspense boundaries mount. Only start counting steady
                // frames once the models and the tree's leaves are present.
                const ready = await page.evaluate(
                    ({ models, autumn }) => {
                        const profile = window.__grediceGameProfile;
                        return (
                            (profile?.sceneResourceCache?.referenced ?? 0) >=
                                models &&
                            (!autumn ||
                                (profile?.autumnGroundLeafClusters ?? 0) > 0) &&
                            !profile?.chunkCompiler?.pendingJobs
                        );
                    },
                    { models: requiredModels[plot], autumn: plot !== 'water' },
                );
                const value = await sample();
                const idle = ready && !value.loading && !value.lodFading;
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
