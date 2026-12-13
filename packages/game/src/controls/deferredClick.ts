import { areBlockInteractionsSuppressed } from './blockInteractionSuppression';

// Keep speculative work out of the input handler. Selection still waits for
// the full double-tap window, even when preparation finishes immediately.
export function scheduleDeferredClick(
    select: () => void,
    delayMs: number,
    prepare?: () => void,
) {
    const preparation =
        prepare && delayMs > 16
            ? setTimeout(() => {
                  if (!areBlockInteractionsSuppressed()) prepare();
              }, 16)
            : undefined;
    const selection = setTimeout(select, delayMs);
    return () => {
        clearTimeout(preparation);
        clearTimeout(selection);
    };
}
