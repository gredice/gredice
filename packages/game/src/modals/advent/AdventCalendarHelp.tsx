import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useId, useRef } from 'react';
import {
    GameMedallionButton,
    gameCardClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import styles from './WinterAdventCalendar.module.css';

const label = 'O kalendaru';

/**
 * The "?" medallion of the winter calendar. It opens a small game card
 * with how the giveaway works and its documents, so they stay out of the
 * calendar itself. Focus moves into the card; Escape or a press outside
 * closes it and focus returns to the medallion.
 */
export function AdventCalendarHelp({ children }: { children: ReactNode }) {
    const headingId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);

    return (
        <Popper
            align="end"
            aria-labelledby={headingId}
            className={cx(
                gameCardClassName,
                'w-72 max-w-[calc(100vw-2rem)] space-y-2 p-4 text-sm leading-snug',
            )}
            data-advent-help=""
            // Inside the modal's focus trap, a card removed while it holds
            // focus hands it to the dialog, which takes it again a frame
            // later. Escape moves focus to the medallion first, while the
            // card is still there, so nothing is lost and nothing takes it.
            onEscapeKeyDown={() => triggerRef.current?.focus()}
            side="bottom"
            sideOffset={8}
            trigger={
                <GameMedallionButton
                    className={styles.help}
                    icon={
                        <span aria-hidden="true" className={styles.helpGlyph}>
                            ?
                        </span>
                    }
                    label={label}
                    ref={triggerRef}
                />
            }
        >
            <p className="font-extrabold" id={headingId}>
                {label}
            </p>
            {children}
        </Popper>
    );
}
