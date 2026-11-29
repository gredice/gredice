import { Modal, type ModalProps } from '@gredice/ui/Modal';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import type { GameTone } from '../game-pieces/GamePieces';
import styles from './GameModal.module.css';
import { GameModalHeader } from './GameModalHeader';

export type GameModalProps = ModalProps & {
    headerAction?: ReactNode;
    headerClassName?: string;
    headerDescription?: ReactNode;
    headerIcon?: ReactNode;
    /** Tone of the medallion the header icon stands on. */
    headerIconTone?: GameTone;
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
    'md:[&>button:last-child]:top-[calc(var(--game-safe-area-top,0px)+0.25rem)] md:[&>button:last-child]:right-[calc(var(--game-safe-area-right,0px)+0.25rem)]',
);

/**
 * Every in-game modal: a cream game card with a chunky tertiary rim. On
 * desktop it is a floating card, thicker along the bottom, with a cream
 * medallion close button; on phones it stays the bottom sheet of
 * `@gredice/ui/Modal`, rimmed along its visible top and sides. The header
 * icon stands on a medallion in `headerIconTone`.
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
                    className={headerClassName}
                    description={headerDescription}
                    icon={headerIcon}
                    iconTone={headerIconTone}
                    title={title}
                />
            ) : null}
            {children}
        </Modal>
    );
}
