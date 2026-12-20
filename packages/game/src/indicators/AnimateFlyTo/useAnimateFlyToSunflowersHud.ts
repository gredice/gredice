import { type AnimationOptions, useAnimateFlyTo } from './useAnimateFlyTo';

const TARGET_SELECTOR = '[data-sunflowers-hud-target]';

/** The sunflower chip's centre, measured when the flight needs it. */
function getSunflowersTarget() {
    const element = document.querySelector<HTMLElement>(TARGET_SELECTOR);
    const rect = element?.getBoundingClientRect();
    // A chip that is mounted but hidden measures as an empty box at 0, 0.
    if (rect && rect.width > 0 && rect.height > 0) {
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
        };
    }

    const isMobile = window.innerWidth < 768;
    const horizontalOffset = isMobile ? 80 : 120;
    const verticalOffset = isMobile ? 110 : 80;
    return {
        x: Math.max(window.innerWidth - horizontalOffset, 0),
        y: verticalOffset,
    };
}

export function useAnimateFlyToSunflowersHud(options: AnimationOptions = {}) {
    return useAnimateFlyTo('sunflowers', getSunflowersTarget, options);
}
