import type { Locator } from '@playwright/test';

/**
 * Contrast of an element's text against the first painted background
 * colour behind it, and how light that background is (0 black, 1 white).
 * Colours are read through a canvas, so `color-mix()` values resolve too.
 * Gradients are not read: an element on one is measured against the
 * surface under it.
 */
export async function readColors(locator: Locator) {
    return locator.evaluate((element) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) {
            throw new Error('No 2D canvas context');
        }
        const read = (color: string) => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            const [red = 0, green = 0, blue = 0, alpha = 0] =
                context.getImageData(0, 0, 1, 1).data;
            return { alpha, channels: [red, green, blue] };
        };
        const luminance = (channels: number[]) => {
            const [red = 0, green = 0, blue = 0] = channels.map((channel) => {
                const value = channel / 255;
                return value <= 0.03928
                    ? value / 12.92
                    : ((value + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        };

        let background = read('#ffffff');
        for (
            let node: Element | null = element;
            node;
            node = node.parentElement
        ) {
            const painted = read(getComputedStyle(node).backgroundColor);
            if (painted.alpha === 255) {
                background = painted;
                break;
            }
        }
        const text = luminance(read(getComputedStyle(element).color).channels);
        const surface = luminance(background.channels);
        return {
            contrast:
                (Math.max(text, surface) + 0.05) /
                (Math.min(text, surface) + 0.05),
            surface,
        };
    });
}
