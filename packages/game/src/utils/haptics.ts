import { previewStorageKey } from '../previewStorageKey';

const HAPTIC_STORAGE_KEY = 'hapticDisabled';
let usePreviewPreference = false;

export function canVibrate() {
    return (
        typeof window !== 'undefined' &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
    );
}

export function isHapticDisabled(isLocalHudPreview = false): boolean {
    if (typeof window === 'undefined') return false;
    return (
        window.localStorage.getItem(
            previewStorageKey(HAPTIC_STORAGE_KEY, isLocalHudPreview),
        ) === 'true'
    );
}

export function setHapticDisabled(
    disabled: boolean,
    isLocalHudPreview = false,
): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
        previewStorageKey(HAPTIC_STORAGE_KEY, isLocalHudPreview),
        String(disabled),
    );
}

function vibrate(pattern: number | number[], isLocalHudPreview: boolean) {
    if (!canVibrate() || isHapticDisabled(isLocalHudPreview)) {
        return;
    }

    navigator.vibrate(pattern);
}

export function triggerPickHaptic(isLocalHudPreview: boolean) {
    vibrate(20, isLocalHudPreview);
}

export function triggerPlaceHaptic(isLocalHudPreview: boolean) {
    vibrate([12, 20, 28], isLocalHudPreview);
}

export function triggerSelectionHaptic(
    isLocalHudPreview = usePreviewPreference,
) {
    vibrate(16, isLocalHudPreview);
}

// The store's synchronous actions invoke selection feedback without a scene argument.
export function withPreviewHaptics<Args extends unknown[], Result>(
    action: (...args: Args) => Result,
) {
    return (...args: Args) => {
        const previousScope = usePreviewPreference;
        usePreviewPreference = true;
        try {
            return action(...args);
        } finally {
            usePreviewPreference = previousScope;
        }
    };
}
