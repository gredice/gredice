import { type RefObject, useLayoutEffect } from 'react';

/** Room for the caret and for rounding between measuring and layout. */
const fittedShare = 0.97;
/** Emoji do not scale evenly with the font size, so one step can miss. */
const maximumFittingSteps = 5;

function fitFontSize(textarea: HTMLTextAreaElement, text: string) {
    // Start from the size the stylesheet gives at this screen size.
    textarea.style.fontSize = '';
    const context = document.createElement('canvas').getContext('2d');
    if (!context) {
        return;
    }
    const style = getComputedStyle(textarea);
    const { fontFamily, fontStyle, fontWeight } = style;
    const available =
        (textarea.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight)) *
        fittedShare;
    if (available <= 0) {
        return;
    }

    const rows = text.split('\n');
    let fontSize = Number.parseFloat(style.fontSize);
    for (let step = 0; step < maximumFittingSteps; step += 1) {
        context.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
        const widest = Math.max(
            ...rows.map((row) => context.measureText(row).width),
        );
        if (widest <= available) {
            break;
        }
        // Rounded down, so the last step never ends just above the limit.
        fontSize = Math.floor(((fontSize * available) / widest) * 100) / 100;
        textarea.style.fontSize = `${fontSize}px`;
    }
}

/**
 * Shrinks the textarea's font until its widest row fits, so rows neither
 * wrap nor get cut off. Text that fits keeps the stylesheet's size.
 */
export function useFittedFontSize(
    ref: RefObject<HTMLTextAreaElement | null>,
    text: string,
) {
    useLayoutEffect(() => {
        const textarea = ref.current;
        if (!textarea) {
            return;
        }
        const fit = () => fitFontSize(textarea, text);
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(textarea);
        // A web font that arrives late has other widths.
        document.fonts.addEventListener('loadingdone', fit);
        return () => {
            observer.disconnect();
            document.fonts.removeEventListener('loadingdone', fit);
        };
    }, [ref, text]);
}
