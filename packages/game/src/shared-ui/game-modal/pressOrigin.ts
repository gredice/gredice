/*
 * Where the player last pressed, so a dialog can grow out of the button
 * that opened it instead of the middle of the screen (GAME_UI.md "Motion":
 * a pop-up grows out of what it belongs to).
 *
 * A pointer press gives its own point, and a drag the point where it was
 * let go. A keyboard press (Enter or Space) gives the middle of the focused
 * control. A dialog that opens long after the last press, by a link, a
 * timer or the game itself, has no origin and grows from its middle.
 */

type Press = { pointerId?: number; time: number; x: number; y: number };

let lastPress: Press | null = null;

/** Past this distance a press has become a drag. */
const dragDistancePx = 10;

function recordPointer(event: PointerEvent) {
    // A right click or a second finger opens nothing.
    if (!event.isPrimary || event.button !== 0) return;
    lastPress = {
        pointerId: event.pointerId,
        time: event.timeStamp,
        x: event.clientX,
        y: event.clientY,
    };
}

/**
 * What a drag opens, it opens where it is dropped: a dialog must not grow
 * out of the place the drag started from.
 */
function recordRelease(event: PointerEvent) {
    if (lastPress?.pointerId !== event.pointerId) return;
    const distance = Math.hypot(
        event.clientX - lastPress.x,
        event.clientY - lastPress.y,
    );
    if (distance <= dragDistancePx) return;
    lastPress = {
        pointerId: event.pointerId,
        time: event.timeStamp,
        x: event.clientX,
        y: event.clientY,
    };
}

/** A press the browser took over, to scroll or pan, opens nothing. */
function forgetCancelled(event: PointerEvent) {
    if (lastPress?.pointerId === event.pointerId) lastPress = null;
}

/** Typing a space or a new line in a field is not a press. */
function isTextEntry(element: Element) {
    if (element instanceof HTMLTextAreaElement) return true;
    if (element instanceof HTMLElement && element.isContentEditable)
        return true;
    return (
        element instanceof HTMLInputElement &&
        !['button', 'checkbox', 'radio', 'submit'].includes(element.type)
    );
}

function recordKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const focused = document.activeElement;
    if (!focused || focused === document.body) return;
    if (event.key === ' ' && isTextEntry(focused)) return;
    const box = focused.getBoundingClientRect();
    lastPress = {
        time: event.timeStamp,
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
    };
}

if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', recordPointer, {
        capture: true,
        passive: true,
    });
    document.addEventListener('pointerup', recordRelease, {
        capture: true,
        passive: true,
    });
    document.addEventListener('pointercancel', forgetCancelled, {
        capture: true,
        passive: true,
    });
    document.addEventListener('keydown', recordKey, {
        capture: true,
        passive: true,
    });
}

/** How long after a press a dialog still counts as opened by it. */
const pressMaxAgeMs = 1000;

/**
 * The `transform-origin` of a dialog centred in the viewport that makes it
 * grow out of the last press, or `undefined` when there was no recent one.
 */
export function readPressTransformOrigin() {
    if (typeof window === 'undefined' || !lastPress) return undefined;
    if (performance.now() - lastPress.time > pressMaxAgeMs) return undefined;
    const offsetX = Math.round(lastPress.x - window.innerWidth / 2);
    const offsetY = Math.round(lastPress.y - window.innerHeight / 2);
    return `calc(50% + ${offsetX}px) calc(50% + ${offsetY}px)`;
}
