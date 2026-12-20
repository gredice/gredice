import { Modal, type ModalProps } from '@gredice/ui/Modal';
import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import {
    type CSSProperties,
    type ReactNode,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { type GameTone, gameCardClassName } from '../game-pieces/GamePieces';
import styles from './GameModal.module.css';
import { GameModalHeader } from './GameModalHeader';
import { readPressTransformOrigin } from './pressOrigin';

/** A guide for a modal, opened from its help medallion in a new tab. */
export type GameModalHelpLink = {
    href: string;
    /** Names the guide; also the medallion's tooltip. */
    label: string;
    onClick?: () => void;
};

/**
 * A short explanation of a modal, shown in a small game card that opens
 * from its help medallion. Use it when there is no guide page to link to.
 */
export type GameModalHelpTip = {
    /** The explanation; a sentence or two. */
    content: ReactNode;
    /** Names the explanation; the card's heading and the medallion's name. */
    label: string;
};

export type GameModalHelp = GameModalHelpLink | GameModalHelpTip;

export type GameModalProps = ModalProps & {
    /**
     * Drops the card: no rim, background, close button, header or help,
     * only the children over the garden. For a game piece edited in place,
     * like the wooden sign, that brings its own cancel and confirm buttons.
     * Escape and a press outside still close it. Phones get the same floating
     * dialog instead of a bottom sheet, near the top edge, so the on-screen
     * keyboard does not cover it. There it focuses itself when it opens, so
     * the keyboard waits for a tap; pass `initialFocus` to change that.
     */
    frameless?: boolean;
    headerAction?: ReactNode;
    headerClassName?: string;
    headerDescription?: ReactNode;
    headerIcon?: ReactNode;
    /** Tone of the medallion the header icon stands on. */
    headerIconTone?: GameTone;
    /**
     * A guide to the modal, shown as a "?" medallion left of the close
     * button: a link to a guide page (`href`) or a short explanation that
     * opens in a card under the medallion (`content`). Leave room for the pair on the right of the first row of a
     * custom header (`md:pr-20`); GameModal does that for its own header.
     */
    help?: GameModalHelp;
    hudLayer?: boolean;
    showHeader?: boolean;
};

const gameModalSurfaceClassName = cx(
    'border-[3px] border-tertiary bg-background shadow-[0_10px_24px_rgb(42_27_15_/_0.16)]',
    // Phones: a bottom sheet, so the rim runs along the top and sides only.
    'rounded-t-[1.75rem] border-b-0 [&>[data-modal-drawer-handle]]:w-14 [&>[data-modal-drawer-handle]]:bg-tertiary',
    // Desktop: a floating card with the thicker bottom rim.
    'md:rounded-[1.625rem] md:border-b-[6px]',
    'md:[padding-top:calc(var(--game-safe-area-top,0px)+1.5rem)] md:[padding-right:calc(var(--game-safe-area-right,0px)+1.5rem)] md:[padding-bottom:calc(var(--game-safe-area-bottom,0px)+1.5rem)] md:[padding-left:calc(var(--game-safe-area-left,0px)+1.5rem)]',
);

/** Matches the phone layouts of `.frameless` in `GameModal.module.css`. */
const framelessPhoneQuery = '(max-width: 767px), (max-height: 30rem)';

/**
 * The point a dialog grows out of: the button that opened it. It is read
 * as the dialog opens, whether `open` is controlled or the dialog opens
 * itself from its `trigger`, and kept while it is open so it shrinks back
 * to the same button.
 */
function useGameModalOrigin(open: boolean | undefined) {
    const [origin, setOrigin] = useState<string>();
    const [wasOpen, setWasOpen] = useState(false);
    const isOpen = Boolean(open);

    if (isOpen !== wasOpen) {
        setWasOpen(isOpen);
        if (isOpen) setOrigin(readPressTransformOrigin());
    }

    return {
        origin,
        /** For a dialog that opens itself from its trigger. */
        readOrigin: () => setOrigin(readPressTransformOrigin()),
    };
}

/** A layout effect in the browser; on the server, where none runs, a plain one. */
const useClientLayoutEffect =
    typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Base UI plays no entrance for a dialog that mounts already open, and the
 * panels loaded on demand (wooden sign, gift box, overview) mount that way
 * the first time they are asked for. Such a dialog is rendered closed for
 * its first commit and opened in a layout effect, before the browser
 * paints, so it pops out of its opener and its backdrop fades in like a
 * dialog opened later, and is never a painted frame without its focus
 * trap or Escape. A dialog that mounts closed, or opens itself from its
 * trigger, renders as it is.
 */
function useOpenAfterMount(open: boolean | undefined) {
    const [held, setHeld] = useState(open === true);
    useClientLayoutEffect(() => {
        if (held) setHeld(false);
    }, [held]);
    return held ? false : open;
}

/**
 * Every in-game modal: a cream game card with a chunky tertiary rim. On
 * desktop it is a floating card, thicker along the bottom, with a cream
 * close medallion set into its top right corner; on phones it stays the
 * bottom sheet of `@gredice/ui/Modal`, rimmed along its visible top and
 * sides. The header icon stands on a medallion in `headerIconTone`, and a
 * `help` guide opens from a matching "?" medallion beside the close one.
 *
 * The desktop card pops out of the button that opened it and shrinks back
 * to it; the phone sheet slides up from the bottom edge.
 */
export function GameModal({
    children,
    className,
    dismissible = true,
    frameless = false,
    headerAction,
    headerClassName,
    headerDescription,
    headerIcon,
    headerIconTone,
    help,
    hideClose,
    hudLayer,
    onOpenChange,
    open,
    overlayClassName,
    showHeader,
    style,
    title,
    ...rest
}: GameModalProps) {
    const framelessContentRef = useRef<HTMLDivElement>(null);
    const { origin, readOrigin } = useGameModalOrigin(open);
    const shownOpen = useOpenAfterMount(open);
    const surfaceStyle: CSSProperties & { '--game-modal-origin'?: string } = {
        ...style,
        '--game-modal-origin': origin,
    };

    function handleOpenChange(nextOpen: boolean) {
        if (nextOpen && open === undefined) readOrigin();
        onOpenChange?.(nextOpen);
    }

    if (frameless) {
        return (
            <Modal
                className={cx(
                    'rounded-none border-0 bg-transparent p-3 shadow-none outline-hidden sm:rounded-none',
                    styles.surface,
                    styles.frameless,
                    hudLayer && 'z-[46]',
                    className,
                )}
                disableMobile
                dismissible={dismissible}
                hideClose
                onOpenChange={handleOpenChange}
                open={shownOpen}
                style={surfaceStyle}
                initialFocus={() =>
                    (window.matchMedia(framelessPhoneQuery).matches &&
                        framelessContentRef.current?.closest<HTMLElement>(
                            '[role="dialog"]',
                        )) ||
                    true
                }
                // A light dim without the blur, so the garden stays in view.
                overlayClassName={cx(
                    'bg-black/40 backdrop-blur-none',
                    hudLayer && 'z-[46]',
                    overlayClassName,
                )}
                title={title}
                {...rest}
            >
                <div className="min-w-0" ref={framelessContentRef}>
                    {children}
                </div>
            </Modal>
        );
    }

    const shouldShowHeader =
        showHeader ?? Boolean(headerIcon || headerAction || headerDescription);
    // Mirrors when `Modal` renders its desktop close button.
    const hasCloseButton = dismissible && !hideClose;

    return (
        <Modal
            className={cx(
                gameModalSurfaceClassName,
                styles.surface,
                hasCloseButton && styles.closeMedallion,
                help && styles.withHelp,
                hudLayer && 'z-[46]',
                className,
            )}
            dismissible={dismissible}
            hideClose={hideClose}
            onOpenChange={handleOpenChange}
            open={shownOpen}
            style={surfaceStyle}
            overlayClassName={cx(hudLayer && 'z-[46]', overlayClassName)}
            title={title}
            {...rest}
        >
            {shouldShowHeader ? (
                <GameModalHeader
                    action={headerAction}
                    className={cx(help && 'md:pr-20', headerClassName)}
                    description={headerDescription}
                    icon={headerIcon}
                    iconTone={headerIconTone}
                    title={title}
                />
            ) : null}
            {children}
            {help && 'content' in help ? (
                <GameModalHelpTipMedallion help={help} />
            ) : help ? (
                <a
                    className={styles.helpMedallion}
                    data-game-modal-help=""
                    href={help.href}
                    onClick={help.onClick}
                    rel="noopener noreferrer"
                    target="_blank"
                    title={help.label}
                >
                    <span aria-hidden className={styles.helpGlyph}>
                        ?
                    </span>
                    <span className="sr-only">
                        {`${help.label} (otvara se u novoj kartici)`}
                    </span>
                </a>
            ) : null}
        </Modal>
    );
}

/**
 * The help medallion of a modal without a guide page: a button that opens
 * a small game card under it. Focus moves into the card, Escape or a press
 * outside closes it and focus returns to the medallion.
 */
function GameModalHelpTipMedallion({ help }: { help: GameModalHelpTip }) {
    const headingId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);

    return (
        <Popper
            align="end"
            aria-labelledby={headingId}
            className={cx(
                gameCardClassName,
                'w-72 max-w-[calc(100vw-2rem)] space-y-1.5 p-4 text-sm leading-snug',
            )}
            data-game-modal-help-tip=""
            // Inside the modal's focus trap the card would hand focus to the
            // dialog as it closes; Escape returns it to the medallion.
            onEscapeKeyDown={() => {
                requestAnimationFrame(() => triggerRef.current?.focus());
            }}
            side="bottom"
            sideOffset={8}
            trigger={
                <button
                    aria-label={help.label}
                    className={styles.helpMedallion}
                    data-game-modal-help=""
                    ref={triggerRef}
                    title={help.label}
                    type="button"
                >
                    <span aria-hidden className={styles.helpGlyph}>
                        ?
                    </span>
                </button>
            }
        >
            <p className="font-extrabold" id={headingId}>
                {help.label}
            </p>
            <div className="space-y-1 text-muted-foreground">
                {help.content}
            </div>
        </Popper>
    );
}
