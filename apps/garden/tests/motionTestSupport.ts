import type { Locator } from '@playwright/test';

/**
 * Waits until nothing in `locator` or under it is still animating or
 * transitioning, so a box read afterwards is the settled one. Pieces scale
 * and move while they arrive (GAME_UI.md "Motion"); measure after that.
 *
 * Motion that has no end is not waited for: a loop like a spinner, an
 * animation that is paused, and one driven by scrolling instead of time,
 * like the fades at the edges of a scrolling dialog.
 *
 * A pop-up holds its starting style for one frame and begins to move on the
 * next, so this looks two frames after it is called.
 */
export async function settleMotion(locator: Locator) {
    await locator.evaluate(async (element) => {
        await new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
        await Promise.all(
            element
                .getAnimations({ subtree: true })
                .filter(
                    (animation) =>
                        animation.timeline instanceof DocumentTimeline &&
                        animation.playState === 'running' &&
                        animation.effect?.getComputedTiming().iterations !==
                            Number.POSITIVE_INFINITY,
                )
                // A cancelled animation rejects; it is over all the same.
                .map((animation) => animation.finished.catch(() => undefined)),
        );
    });
}
