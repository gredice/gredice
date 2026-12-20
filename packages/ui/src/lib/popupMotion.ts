/*
 * How floating surfaces enter and leave. Base UI sets `data-starting-style`
 * for the first frame of an opening popup and `data-ending-style` while it
 * closes, then waits for the transition before unmounting. These are
 * therefore transitions: a keyframe animation scoped to
 * `data-starting-style` is removed with the attribute after one frame, so it
 * never plays and the popup snaps open.
 *
 * Under reduced motion the change is instant.
 */

/**
 * A popover, menu or select list: it fades in and grows out of its anchor
 * (`--transform-origin` comes from the Base UI positioner), and leaves the
 * same way however it is closed, Escape and the keyboard included.
 */
export const popupMotionClassName =
    'origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-out data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none';

/**
 * A tooltip moves like any popup, except where Base UI marks it
 * `data-instant`: the next tooltip in a group, or one shown for keyboard
 * focus, appears at once.
 */
export const tooltipMotionClassName = `${popupMotionClassName} data-[instant]:transition-none`;

/** A centred dialog: it fades in and grows slightly from its middle. */
export const dialogMotionClassName =
    'transition-[opacity,scale] duration-200 ease-out data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none';

/** The dimmed layer behind a dialog. */
export const backdropMotionClassName =
    'transition-opacity duration-200 ease-out data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none';
