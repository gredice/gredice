import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { Ref } from 'react';
import { blockOptionsArtSrc } from '../../blockOptions/blockOptionsArtwork';
import type { AdventCalendarDay } from '../../hooks/adventCampaignRequests';
import { gamePopClassName } from '../../shared-ui/game-motion';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';
import { getAdventDayLabel } from './AdventDayCell';
import styles from './WinterAdventCalendar.module.css';
import { getWinterAdventGift } from './winterAdventGifts';

/** A low lip of snow along the top of a door that is still closed. */
const snowLip =
    'M3 12C3 5 12 2.5 24 2.5H96C108 2.5 117 5 117 12c0 5-5 6.5-9 3.5-3 5-11 5-14.5 0-4 4.5-12 4.500-16 0-4.500 5-13.500 5-18 0-4.500 4.500-12.500 4.500-17 0-4 5-12 5-16 0C19 19.500 12 20 9 15.500 6 17.500 3 16 3 12Z';

/**
 * One door of the winter calendar, as a game piece whose shape shows its
 * state: a raised cream tile holding a wrapped gift while it waits, the
 * sunflower tone with a ring on the day it can be opened, a pressed-in
 * socket with the check artwork once opened, and a flat dashed outline when
 * it was missed. The gift never shows what is inside.
 */
export function WinterAdventDay({
    day,
    status,
    isToday,
    retry,
    disabled,
    onClick,
    buttonRef,
    id,
    opening = false,
    returned = false,
}: {
    day: number;
    status: AdventCalendarDay['status'];
    isToday: boolean;
    retry: boolean;
    /** Pressed and opening: the door stays sunk and its gift shakes. */
    opening?: boolean;
    /** Back from this door's award or detail: its check pops in. */
    returned?: boolean;
    disabled: boolean;
    onClick: () => void;
    buttonRef?: Ref<HTMLButtonElement>;
    id?: string;
}) {
    const available = status === 'available';
    const wrapped = status === 'available' || status === 'future';
    const gift = getWinterAdventGift(day);
    const action = retry
        ? 'Ponovi'
        : available
          ? isToday
              ? 'Danas'
              : 'Još danas'
          : '';

    return (
        <button
            aria-current={isToday ? 'date' : undefined}
            aria-description={`${day}. prosinca`}
            aria-label={`${getAdventDayLabel(day, isToday, status)}${retry ? ', pokušaj ponovno' : ''}`}
            className={cx(gameToneClassName, styles.day)}
            data-advent-day={day}
            data-advent-day-state={status}
            data-available-today={(isToday && available) || undefined}
            data-opening={opening || undefined}
            data-tone={available ? 'sunflower' : 'cream'}
            disabled={disabled}
            id={id}
            onClick={onClick}
            ref={buttonRef}
            type="button"
        >
            {wrapped && (
                <span
                    aria-hidden="true"
                    className={styles.gift}
                    data-advent-gift={gift.box}
                    data-advent-gift-tint={gift.tint}
                />
            )}
            {status === 'future' && day !== 24 && (
                <svg
                    aria-hidden="true"
                    className={styles.snowCap}
                    data-advent-snow=""
                    focusable="false"
                    preserveAspectRatio="none"
                    viewBox="0 0 120 22"
                >
                    <path d={snowLip} />
                </svg>
            )}
            {status === 'opened' && (
                <Image
                    alt=""
                    aria-hidden="true"
                    className={cx(
                        styles.openedMark,
                        returned && gamePopClassName,
                    )}
                    data-advent-opened-mark=""
                    draggable={false}
                    height={44}
                    src={blockOptionsArtSrc.confirm}
                    unoptimized
                    width={44}
                />
            )}
            <span
                aria-hidden="true"
                className={cx(gameToneClassName, styles.dayNumber)}
                data-tone={available || day === 24 ? 'sunflower' : 'cream'}
            >
                {String(day).padStart(2, '0')}
            </span>
            {action && (
                <span
                    aria-hidden="true"
                    className={cx(gameToneClassName, styles.dayAction)}
                    data-tone={retry ? 'ripe' : 'sunflower'}
                >
                    {action}
                </span>
            )}
        </button>
    );
}
