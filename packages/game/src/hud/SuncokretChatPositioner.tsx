import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import {
    type CSSProperties,
    type ReactNode,
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { GamePresence } from '../shared-ui/game-motion';

const desktopChatQuery = '(min-width: 768px)';

function subscribeToDesktopChatLayout(onChange: () => void) {
    const mediaQuery = window.matchMedia(desktopChatQuery);
    mediaQuery.addEventListener('change', onChange);
    return () => mediaQuery.removeEventListener('change', onChange);
}

function desktopChatLayoutSnapshot() {
    return window.matchMedia(desktopChatQuery).matches;
}

/** A layout effect in the browser; on the server, where none runs, a plain one. */
const useClientLayoutEffect =
    typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Base UI plays no entrance for a popup that mounts already open, and the
 * chat panel, loaded on demand, mounts that way the first time it is asked
 * for. Such a popup is rendered closed for its first commit and opened in a
 * layout effect, before the browser paints, so it grows out of the
 * medallion like a chat opened later and is never a painted frame without
 * its focus handling or Escape (as `GameModal` does). A popup that mounts
 * closed renders as it is.
 */
function useOpenAfterMount(open: boolean) {
    const [held, setHeld] = useState(open);
    useClientLayoutEffect(() => {
        if (held) setHeld(false);
    }, [held]);
    return held ? false : open;
}

/**
 * Where the phone card grows from: the middle of the button that opened
 * the chat, in the card frame's own box. The frame is pinned 0.5 rem inside
 * the safe area at the bottom, so the point is measured from its left and
 * bottom edges. Without that button on screen (gone, or hidden with no box)
 * it grows from the bottom corner the medallion stands in.
 */
function phoneGrowOrigin(
    anchorElement: HTMLElement | null,
    isCloseup: boolean,
) {
    const rect = anchorElement?.isConnected
        ? anchorElement.getBoundingClientRect()
        : null;
    if (!rect || (rect.width === 0 && rect.height === 0)) {
        return isCloseup ? '0% 100%' : '100% 100%';
    }
    const fromLeft = Math.round(rect.left + rect.width / 2);
    const fromBottom = Math.round(
        window.innerHeight - (rect.top + rect.height / 2),
    );
    return `calc(${fromLeft}px - var(--game-safe-area-left, 0px) - 0.5rem) calc(100% - ${fromBottom}px + var(--game-safe-area-bottom, 0px) + 0.5rem)`;
}

/**
 * Places the open chat: beside the Suncokret medallion on wide screens, as
 * a card along the bottom edge on phones. It grows out of the medallion's
 * side with the game's card pop and shrinks back into it when `open` turns
 * false, so keep rendering it while the chat closes.
 */
export function SuncokretChatPositioner({
    anchorElement,
    children,
    isCloseup,
    onClose,
    open = true,
}: {
    anchorElement: HTMLElement | null;
    children: ReactNode;
    isCloseup: boolean;
    onClose: () => void;
    open?: boolean;
}) {
    const desktop = useSyncExternalStore(
        subscribeToDesktopChatLayout,
        desktopChatLayoutSnapshot,
        () => false,
    );
    const shownOpen = useOpenAfterMount(open);
    // The phone card's origin is read as it opens and kept, so it shrinks
    // back where it came from and nothing moves it mid-pop.
    const [wasOpen, setWasOpen] = useState(false);
    const [phoneOrigin, setPhoneOrigin] = useState<string>();
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setPhoneOrigin(phoneGrowOrigin(anchorElement, isCloseup));
    }
    const virtualRef = useMemo(
        () => (anchorElement ? { current: anchorElement } : undefined),
        [anchorElement],
    );

    if (desktop && anchorElement?.isConnected && virtualRef) {
        const anchorRect = anchorElement.getBoundingClientRect();
        const anchorCenter = anchorRect.left + anchorRect.width / 2;
        const side = anchorCenter < window.innerWidth / 2 ? 'right' : 'left';

        return (
            <Popper
                align="center"
                className="z-[60] !w-[440px] max-w-[calc(100vw-var(--game-safe-area-left,0px)-var(--game-safe-area-right,0px)-1rem)] border-0 bg-transparent p-0 shadow-none"
                data-suncokret-placement="anchored"
                onOpenChange={(nextOpen) => {
                    if (!nextOpen) {
                        onClose();
                    }
                }}
                open={shownOpen}
                positionerClassName="z-[60] data-[base-ui-inert]:pointer-events-none data-[base-ui-inert]:z-40"
                side={side}
                sideOffset={12}
                virtualRef={virtualRef}
            >
                {children}
            </Popper>
        );
    }

    // On phones the card grows out of the button that opened it.
    const growFrom: CSSProperties & Record<'--motion-origin', string> = {
        '--motion-origin':
            phoneOrigin ?? phoneGrowOrigin(anchorElement, isCloseup),
    };
    return createPortal(
        <GamePresence
            className={cx(
                'pointer-events-auto fixed bottom-[calc(var(--game-safe-area-bottom,0px)+0.5rem)] left-[calc(var(--game-safe-area-left,0px)+0.5rem)] right-[calc(var(--game-safe-area-right,0px)+0.5rem)] z-[60] flex justify-center md:block',
                isCloseup
                    ? 'md:right-auto md:left-[calc(var(--game-safe-area-left,0px)+0.5rem)]'
                    : 'md:right-[calc(var(--game-safe-area-right,0px)+0.5rem)] md:left-auto',
            )}
            data-suncokret-placement={
                isCloseup ? 'bottom-left' : 'bottom-right'
            }
            motion="popCard"
            style={growFrom}
            visible={open}
        >
            {children}
        </GamePresence>,
        document.body,
    );
}
