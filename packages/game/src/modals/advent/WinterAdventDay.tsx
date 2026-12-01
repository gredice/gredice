import type { Ref } from 'react';
import type { AdventCalendarDay } from '../../hooks/adventCampaignRequests';
import { getAdventDayLabel } from './AdventDayCell';
import styles from './WinterAdventCalendar.module.css';
import { WinterAdventCurvedDoor } from './WinterAdventCurvedDoor';
import { winterAdventSnowPaths } from './winterAdventSnow';

const dayVariants = [1, 2, 3, 4, 5, 6] as const;
const symbols = {
    available: '✦',
    opened: '✓',
    future: '○',
    missed: '−',
};

export function WinterAdventDay({
    day,
    status,
    isToday,
    retry,
    disabled,
    onClick,
    buttonRef,
    id,
}: {
    day: number;
    status: AdventCalendarDay['status'];
    isToday: boolean;
    retry: boolean;
    disabled: boolean;
    onClick: () => void;
    buttonRef?: Ref<HTMLButtonElement>;
    id?: string;
}) {
    const variant =
        day === 24 ? 2 : dayVariants[(day - 1) % dayVariants.length];
    const curved = variant === 3 || variant === 6;
    const opened = status === 'opened';
    const digits = String(day).padStart(2, '0');
    const action = retry
        ? 'Ponovi'
        : isToday && status === 'available'
          ? 'Danas'
          : '';

    return (
        <button
            aria-current={isToday ? 'date' : undefined}
            aria-description={`${day}. prosinca`}
            aria-label={`${getAdventDayLabel(day, isToday, status)}${retry ? ', pokušaj ponovno' : ''}`}
            className={styles.day}
            data-advent-day={day}
            data-advent-day-state={status}
            data-variant={variant}
            data-curved={curved || undefined}
            data-available-today={
                (isToday && status === 'available') || undefined
            }
            disabled={disabled}
            id={id}
            onClick={onClick}
            ref={buttonRef}
            type="button"
        >
            {day === 24 && (
                <span aria-hidden="true" className={styles.giftBow} />
            )}
            {curved ? (
                <WinterAdventCurvedDoor day={day} snowy={!opened} />
            ) : (
                <span aria-hidden="true" className={styles.doorDetail} />
            )}
            {!opened && (
                <>
                    <span aria-hidden="true" className={styles.doorWindow} />
                    {variant !== 3 && variant !== 6 && (
                        <svg
                            aria-hidden="true"
                            className={styles.snowCap}
                            data-advent-snow=""
                            focusable="false"
                            preserveAspectRatio="none"
                            viewBox="0 0 120 30"
                        >
                            <path d={winterAdventSnowPaths[variant]} />
                        </svg>
                    )}
                </>
            )}
            <span aria-hidden="true" className={styles.stateIcon}>
                {retry ? '↻' : symbols[status]}
            </span>
            {opened ? (
                <span
                    aria-hidden="true"
                    className={styles.tornNumber}
                    data-advent-torn-label=""
                >
                    <span>{digits[0]}</span>
                    <span>{digits[1]}</span>
                </span>
            ) : (
                <span aria-hidden="true" className={styles.dayNumber}>
                    {digits}
                </span>
            )}
            {action && (
                <span aria-hidden="true" className={styles.dayAction}>
                    {action}
                </span>
            )}
        </button>
    );
}
