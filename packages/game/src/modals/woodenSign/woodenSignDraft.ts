import {
    sanitizeWoodenSignDraft,
    woodenSignMessageMaxLines,
} from '@gredice/js/woodenSign';

/**
 * Fits typed text into the sign's two rows and finds where the caret goes.
 * Reflowing keeps the order of the characters, so the text before the
 * caret, reflowed on its own, is as long as the caret's new offset.
 */
export function reflowWoodenSignDraft(value: string, caret: number) {
    const reflowed = sanitizeWoodenSignDraft(value);
    const beforeCaret = sanitizeWoodenSignDraft(value.slice(0, caret));
    return {
        caret: Math.min(beforeCaret.length, reflowed.length),
        value: reflowed,
    };
}

/**
 * When a line break made a row the sign does not have, which would push the
 * last row off it, returns the selection to restore in the `previous` text.
 * Returns null when the break fits. `caret` is the offset after the break.
 */
export function undoExtraWoodenSignRow(
    value: string,
    previous: string,
    caret: number,
) {
    if (value.split('\n').length <= woodenSignMessageMaxLines) {
        return null;
    }
    const start = Math.max(caret - 1, 0);
    const replacedLength = Math.max(previous.length - (value.length - 1), 0);
    return { end: start + replacedLength, start };
}
