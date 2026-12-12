import { test } from '@playwright/experimental-ct-react';
import type { Locator } from '@playwright/test';

// Precipitation and moving bats are for visual review. Normal test runs
// keep those images in the run output so they don't rewrite the review.
export async function captureAnimatedDecoration(
    fixture: Locator,
    name: string,
) {
    const info = test.info();
    const update = info.config.updateSnapshots;
    await fixture.screenshot({
        path:
            update === 'all' || update === 'changed'
                ? info.snapshotPath(name)
                : info.outputPath(name),
    });
}
