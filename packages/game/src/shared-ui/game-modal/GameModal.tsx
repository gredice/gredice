import { Modal, type ModalProps } from '@gredice/ui/Modal';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import type { GameTone } from '../game-pieces/GamePieces';
import styles from './GameModal.module.css';
import { GameModalHeader } from './GameModalHeader';

/** A guide for a modal, opened from its help medallion in a new tab. */
export type GameModalHelp = {
    href: string;
    /** Names the guide; also the medallion's tooltip. */
    label: string;
    onClick?: () => void;
};

export type GameModalProps = ModalProps & {
    headerAction?: ReactNode;
    headerClassName?: string;
    headerDescription?: ReactNode;
    headerIcon?: ReactNode;
    /** Tone of the medallion the header icon stands on. */
    headerIconTone?: GameTone;
    /**
     * A guide to the modal, shown as a "?" medallion left of the close
     * button. Leave room for the pair on the right of the first row of a
     * custom header (`md:pr-20`); GameModalHeader does that itself.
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

/**
 * Every in-game modal: a cream game card with a chunky tertiary rim. On
 * desktop it is a floating card, thicker along the bottom, with a cream
 * close medallion set into its top right corner; on phones it stays the
 * bottom sheet of `@gredice/ui/Modal`, rimmed along its visible top and
 * sides. The header icon stands on a medallion in `headerIconTone`, and a
 * `help` guide opens from a matching "?" medallion beside the close one.
 */
export function GameModal({
    children,
    className,
    dismissible = true,
    headerAction,
    headerClassName,
    headerDescription,
    headerIcon,
    headerIconTone,
    help,
    hideClose,
    hudLayer,
    overlayClassName,
    showHeader,
    title,
    ...rest
}: GameModalProps) {
    const shouldShowHeader =
        showHeader ?? Boolean(headerIcon || headerAction || headerDescription);
    // Mirrors when `Modal` renders its desktop close button.
    const hasCloseButton = dismissible && !hideClose;

    return (
        <Modal
            className={cx(
                gameModalSurfaceClassName,
                hasCloseButton && styles.closeMedallion,
                help && styles.withHelp,
                hudLayer && 'z-[46]',
                className,
            )}
            dismissible={dismissible}
            hideClose={hideClose}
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
            {help ? (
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
