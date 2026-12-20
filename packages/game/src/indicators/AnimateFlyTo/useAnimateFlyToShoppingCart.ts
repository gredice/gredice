import { type AnimationOptions, useAnimateFlyTo } from './useAnimateFlyTo';

const TARGET_SELECTOR = '[data-shopping-cart-hud-shell]';

/**
 * The basket medallion's centre. Before the first item the basket is not in
 * the HUD yet; aim at where it arrives, under the profile card.
 */
function getShoppingCartTarget() {
    const element = document.querySelector<HTMLElement>(TARGET_SELECTOR);
    if (element) {
        const rect = element.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            return {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
            };
        }
    }

    const isMobile = window.innerWidth < 768;
    return { x: isMobile ? 40 : 44, y: isMobile ? 150 : 170 };
}

export function useAnimateFlyToShoppingCart(options: AnimationOptions = {}) {
    return useAnimateFlyTo('shopping-cart', getShoppingCartTarget, options);
}
