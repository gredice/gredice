'use client';

import {
    buildEventCalendarMonths,
    type EventCalendarDay,
    type EventCalendarEntry,
    type EventCalendarEntryTone,
    type EventCalendarMonth,
    formatEventCalendarDayKey,
    startOfEventCalendarDay,
} from '@gredice/ui/EventCalendar';
import { ArrowLeft, ArrowRight } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { Spinner } from '@gredice/ui/Spinner';
import { cx } from '@gredice/ui/utils';
import {
    type HTMLAttributes,
    type KeyboardEvent,
    type ReactNode,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { gameSwapClassName } from '../game-motion';
import {
    GameMedallionButton,
    gameCandyClassName,
    gameCardClassName,
    gameSocketClassName,
    gameToneClassName,
} from '../game-pieces/GamePieces';
import styles from './GameEventCalendar.module.css';

export type GameEventCalendarLegend = Partial<
    Record<EventCalendarEntryTone, string>
>;

export type GameEventCalendarProps = Omit<
    HTMLAttributes<HTMLDivElement>,
    'children' | 'onSelect'
> & {
    /** Role colour of the done and planned markers: grass, or water blue. */
    accent?: 'default' | 'blue';
    entries: EventCalendarEntry[];
    emptyLabel?: ReactNode;
    error?: boolean;
    errorLabel?: ReactNode;
    isDateDisabled?: (date: Date) => boolean;
    isLoading?: boolean;
    /**
     * Names of the marker tones, listed under the grid. Only the tones the
     * entries use are listed, in this order, followed by today's ring.
     */
    legend?: GameEventCalendarLegend;
    loadingLabel?: ReactNode;
    maxSelectableDate?: Date;
    minSelectableDate?: Date;
    onDateSelect?: (date: Date) => void;
    referenceDate?: Date;
    selectedDate?: Date | null;
    visibleFrom?: Date;
    visibleTo?: Date;
};

const weekDays = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];
const visibleMarkerCount = 3;
const legendTones = [
    'completed',
    'success',
    'scheduled',
    'info',
    'cart',
    'preview',
    'warning',
    'danger',
    'neutral',
] satisfies EventCalendarEntryTone[];

const monthFormatter = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    year: 'numeric',
});
const dayFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
});
const detailsDayFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
});

function monthKeyOf(date: Date) {
    return formatEventCalendarDayKey(date).slice(0, 7);
}

function addDays(date: Date, days: number) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function dayTime(date: Date) {
    return startOfEventCalendarDay(date).getTime();
}

function dayTitle(day: EventCalendarDay, isSelected: boolean) {
    const dateLabel = dayFormatter.format(day.date);
    const suffix = isSelected ? ', odabrano' : '';

    if (day.entries.length === 0) {
        return `${dateLabel}${suffix}`;
    }

    const labels = day.entries.map((entry) => entry.label).join(', ');
    return `${dateLabel}${suffix}: ${labels}`;
}

function monthDays(month: EventCalendarMonth) {
    return month.weeks.flatMap((week) =>
        week.flatMap((day) => (day ? [day] : [])),
    );
}

/** The day details that open from a day with entries. */
function GameEventCalendarDayDetails({ day }: { day: EventCalendarDay }) {
    return (
        <div className={styles.details} data-game-calendar-day-details="">
            <p className={styles.detailsDate}>
                {detailsDayFormatter.format(day.date)}
            </p>
            <ul className={styles.detailsList}>
                {day.entries.map((entry) => (
                    <li className={styles.detailsEntry} key={entry.id}>
                        {entry.visual ? (
                            <span
                                className={styles.detailsVisual}
                                data-event-calendar-entry-visual
                            >
                                {entry.visual}
                            </span>
                        ) : null}
                        <span className={styles.detailsText}>
                            <span className={styles.detailsLabel}>
                                {entry.label}
                            </span>
                            {entry.meta ? (
                                <span className={styles.detailsMeta}>
                                    {entry.meta}
                                </span>
                            ) : null}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function GameEventCalendarDayView({
    column,
    day,
    isSelectable,
    isSelected,
    isTabStop,
    isToday,
    onDateSelect,
    onDayKeyDown,
    onFocusDay,
    onKeepFocus,
    takeKeptFocus,
}: {
    /** The grid column of the day, when it does not follow the day before. */
    column?: number;
    day: EventCalendarDay;
    isSelectable: boolean;
    isSelected: boolean;
    isTabStop: boolean;
    isToday: boolean;
    onDateSelect?: (date: Date) => void;
    onDayKeyDown: (
        event: KeyboardEvent<HTMLButtonElement>,
        day: EventCalendarDay,
    ) => void;
    onFocusDay: (key: string) => void;
    /** Asks for focus to come back to the day if picking it remounts it. */
    onKeepFocus: (key: string) => void;
    /** Whether the day, just mounted, is owed the focus it had. */
    takeKeptFocus: (key: string, element: HTMLElement) => boolean;
}) {
    const hasEntries = day.entries.length > 0;
    const placement = column ? { gridColumnStart: column } : undefined;
    const pieceClassName = isSelected
        ? gameCandyClassName()
        : isSelectable
          ? gameSocketClassName
          : styles.dayFlat;
    const dayNumber = (
        <span
            className={styles.dayNumber}
            data-event-calendar-today-marker={isToday ? true : undefined}
        >
            {day.dayOfMonth}
        </span>
    );

    if (!hasEntries && !onDateSelect) {
        return (
            <div
                className={cx(styles.day, styles.dayFlat)}
                data-today={isToday ? 'true' : undefined}
                style={placement}
            >
                {dayNumber}
            </div>
        );
    }

    const content = (
        <button
            type="button"
            className={cx(styles.day, pieceClassName)}
            aria-current={isToday ? 'date' : undefined}
            aria-label={dayTitle(day, isSelected)}
            aria-pressed={onDateSelect ? isSelected : undefined}
            data-event-calendar-selected={isSelected ? true : undefined}
            data-game-calendar-day={day.key}
            data-has-entries={hasEntries ? 'true' : undefined}
            data-selectable={isSelectable ? 'true' : undefined}
            data-today={isToday ? 'true' : undefined}
            data-tone={isSelected ? 'grass' : undefined}
            disabled={!hasEntries && !isSelectable}
            style={placement}
            tabIndex={isTabStop ? 0 : -1}
            ref={(element) => {
                if (element && takeKeptFocus(day.key, element)) {
                    element.focus();
                }
            }}
            onClick={(event) => {
                if (isSelectable) {
                    // Picking an empty day gives it its first entry, which
                    // remounts it as the trigger of its details.
                    if (
                        !hasEntries &&
                        document.activeElement === event.currentTarget
                    ) {
                        onKeepFocus(day.key);
                    }
                    onDateSelect?.(day.date);
                }
            }}
            onFocus={() => onFocusDay(day.key)}
            onKeyDown={(event) => onDayKeyDown(event, day)}
        >
            {hasEntries ? (
                <span
                    aria-hidden
                    className={styles.markers}
                    data-event-calendar-markers
                >
                    {day.entries.slice(0, visibleMarkerCount).map((entry) => (
                        <span
                            key={entry.id}
                            className={styles.marker}
                            data-event-calendar-marker
                            data-event-calendar-tone={entry.tone ?? 'info'}
                            data-marker={entry.tone ?? 'info'}
                        />
                    ))}
                </span>
            ) : null}
            {dayNumber}
        </button>
    );

    if (!hasEntries) {
        return content;
    }

    return (
        <Popper
            className={cx(gameCardClassName, styles.detailsCard)}
            side="top"
            sideOffset={6}
            trigger={content}
        >
            <GameEventCalendarDayDetails day={day} />
        </Popper>
    );
}

/**
 * The month calendar of the game: a board of day tiles in the party-game
 * style. Days that can be picked stand up as cream sockets, the picked day
 * is a grass candy piece, today wears a sunflower ring and the other days
 * lie flat. Dots under a day mark its entries (filled when done, hollow
 * when planned); a day with entries opens their details in a small card.
 *
 * It draws the month model of `@gredice/ui/EventCalendar` and takes the
 * same props, so the two stay interchangeable. One day is in the tab order;
 * arrow keys move between the days, Home and End through the week, Page Up
 * and Page Down through the months, and Enter or Space picks the day.
 */
export function GameEventCalendar({
    accent = 'default',
    className,
    emptyLabel = 'Nema zabilježenih događaja.',
    entries,
    error,
    errorLabel = 'Kalendar nije dostupan.',
    isDateDisabled,
    isLoading,
    legend,
    loadingLabel = 'Učitavanje...',
    maxSelectableDate,
    minSelectableDate,
    onDateSelect,
    referenceDate,
    selectedDate,
    visibleFrom,
    visibleTo,
    ...rest
}: GameEventCalendarProps) {
    const months = useMemo(
        () => buildEventCalendarMonths({ entries, visibleFrom, visibleTo }),
        [entries, visibleFrom, visibleTo],
    );
    const today = referenceDate ?? new Date();
    const todayKey = formatEventCalendarDayKey(today);
    const selectedDayKey = selectedDate
        ? formatEventCalendarDayKey(selectedDate)
        : null;
    const selectedDateMonthKey = selectedDate ? monthKeyOf(selectedDate) : null;
    const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(
        null,
    );
    const [focusedDayKey, setFocusedDayKey] = useState<string | null>(null);
    const pendingFocusDayKey = useRef<string | null>(null);
    const keptFocusDayKey = useRef<string | null>(null);
    const gridRef = useRef<HTMLDivElement>(null);

    // Kept focus is owed to the next commit only. Refs attach before
    // effects run, so a remounted day has claimed it by now.
    useEffect(() => {
        keptFocusDayKey.current = null;
    });

    /**
     * A picked day that remounted takes its focus back, unless focus has
     * moved on to another control in the meantime.
     */
    function takeKeptFocus(dayKey: string, element: HTMLElement) {
        if (keptFocusDayKey.current !== dayKey) {
            return false;
        }

        keptFocusDayKey.current = null;
        const active = document.activeElement;
        return (
            active !== element &&
            (!active || active === document.body || active.contains(element))
        );
    }

    useEffect(() => {
        if (months.length === 0) {
            setSelectedMonthKey(null);
            return;
        }

        setSelectedMonthKey((currentKey) => {
            if (
                currentKey &&
                months.some((month) => month.key === currentKey)
            ) {
                return currentKey;
            }

            if (
                selectedDateMonthKey &&
                months.some((month) => month.key === selectedDateMonthKey)
            ) {
                return selectedDateMonthKey;
            }

            return months[months.length - 1].key;
        });
    }, [months, selectedDateMonthKey]);

    const fallbackMonthKey =
        selectedDateMonthKey &&
        months.some((month) => month.key === selectedDateMonthKey)
            ? selectedDateMonthKey
            : (months[months.length - 1]?.key ?? null);
    const requestedMonthKey = selectedMonthKey ?? fallbackMonthKey;
    const requestedMonthIndex = requestedMonthKey
        ? months.findIndex((month) => month.key === requestedMonthKey)
        : -1;
    const selectedMonthIndex =
        months.length === 0
            ? -1
            : requestedMonthIndex >= 0
              ? requestedMonthIndex
              : months.length - 1;
    const selectedMonth =
        selectedMonthIndex >= 0 ? months[selectedMonthIndex] : null;
    const canGoBack = selectedMonthIndex > 0;
    // A new month slides in from the side it lies on. The month the
    // calendar opens on is simply there.
    const [shownMonth, setShownMonth] = useState<{
        direction: 'backward' | 'forward';
        index: number;
        key: string | null;
        moved: boolean;
    }>({
        direction: 'forward',
        index: selectedMonthIndex,
        key: selectedMonth?.key ?? null,
        moved: false,
    });
    if (selectedMonth && shownMonth.key !== selectedMonth.key) {
        setShownMonth({
            direction:
                selectedMonthIndex < shownMonth.index ? 'backward' : 'forward',
            index: selectedMonthIndex,
            key: selectedMonth.key,
            moved: shownMonth.key !== null,
        });
    }
    const canGoForward =
        selectedMonthIndex >= 0 && selectedMonthIndex < months.length - 1;

    function isSelectableDay(day: EventCalendarDay) {
        if (!onDateSelect) {
            return false;
        }

        const time = dayTime(day.date);
        return !(
            (minSelectableDate && time < dayTime(minSelectableDate)) ||
            (maxSelectableDate && time > dayTime(maxSelectableDate)) ||
            isDateDisabled?.(day.date) === true
        );
    }

    /** A day the keyboard can land on: it is a button and not disabled. */
    function isFocusableDay(day: EventCalendarDay) {
        return day.entries.length > 0 || isSelectableDay(day);
    }

    const visibleDays = selectedMonth ? monthDays(selectedMonth) : [];
    const focusableVisibleDays = visibleDays.filter(isFocusableDay);
    // The one day in the tab order: the day last focused, else the picked
    // day, else today, else the first day that can be picked.
    const tabStopDayKey =
        [focusedDayKey, selectedDayKey, todayKey].find((key) =>
            focusableVisibleDays.some((day) => day.key === key),
        ) ??
        (focusableVisibleDays.find(isSelectableDay) ?? focusableVisibleDays[0])
            ?.key;

    const selectedMonthKeyForFocus = selectedMonth?.key;
    useEffect(() => {
        const dayKey = pendingFocusDayKey.current;
        if (!dayKey || !selectedMonthKeyForFocus) {
            return;
        }

        pendingFocusDayKey.current = null;
        gridRef.current
            ?.querySelector<HTMLButtonElement>(
                `[data-game-calendar-day="${dayKey}"]`,
            )
            ?.focus();
    }, [selectedMonthKeyForFocus]);

    function focusDay(day: EventCalendarDay) {
        setFocusedDayKey(day.key);
        const dayMonthKey = monthKeyOf(day.date);
        if (dayMonthKey !== selectedMonth?.key) {
            pendingFocusDayKey.current = day.key;
            setSelectedMonthKey(dayMonthKey);
            return;
        }

        gridRef.current
            ?.querySelector<HTMLButtonElement>(
                `[data-game-calendar-day="${day.key}"]`,
            )
            ?.focus();
    }

    function handleDayKeyDown(
        event: KeyboardEvent<HTMLButtonElement>,
        current: EventCalendarDay,
    ) {
        if (event.altKey || event.ctrlKey || event.metaKey) {
            return;
        }

        const focusableDays = months.flatMap(monthDays).filter(isFocusableDay);
        const currentIndex = focusableDays.findIndex(
            (day) => day.key === current.key,
        );
        const dayAt = (date: Date) => {
            const key = formatEventCalendarDayKey(date);
            return focusableDays.find((day) => day.key === key);
        };
        const weekStart = addDays(
            current.date,
            -((current.date.getDay() + 6) % 7),
        );
        const week = Array.from({ length: 7 }, (_, index) =>
            dayAt(addDays(weekStart, index)),
        ).flatMap((day) => (day ? [day] : []));
        // The same day of another month, or the nearest day there that
        // can be focused.
        const dayInMonth = (monthOffset: number) => {
            const monthKey = monthKeyOf(
                new Date(
                    current.date.getFullYear(),
                    current.date.getMonth() + monthOffset,
                    1,
                ),
            );
            return focusableDays
                .filter((day) => monthKeyOf(day.date) === monthKey)
                .sort(
                    (left, right) =>
                        Math.abs(left.dayOfMonth - current.dayOfMonth) -
                        Math.abs(right.dayOfMonth - current.dayOfMonth),
                )[0];
        };
        const move = () => {
            switch (event.key) {
                case 'ArrowLeft':
                    return focusableDays[currentIndex - 1];
                case 'ArrowRight':
                    return focusableDays[currentIndex + 1];
                case 'ArrowUp':
                    return dayAt(addDays(current.date, -7));
                case 'ArrowDown':
                    return dayAt(addDays(current.date, 7));
                case 'Home':
                    return week[0];
                case 'End':
                    return week[week.length - 1];
                case 'PageUp':
                    return dayInMonth(-1);
                case 'PageDown':
                    return dayInMonth(1);
                default:
                    return null;
            }
        };
        const target = move();
        if (target === null) {
            return;
        }

        // The grid owns these keys, so the sheet under it does not scroll.
        event.preventDefault();
        if (target && target.key !== current.key) {
            focusDay(target);
        }
    }

    const usedTones = new Set(entries.map((entry) => entry.tone ?? 'info'));
    const legendItems = legend
        ? legendTones.flatMap((tone) => {
              const label = legend[tone];
              return label && usedTones.has(tone) ? [{ label, tone }] : [];
          })
        : [];
    const showTodayInLegend =
        legend !== undefined &&
        months.some((month) => month.key === monthKeyOf(today));

    return (
        <div
            className={cx(styles.calendar, className)}
            data-accent={accent}
            data-event-calendar
            data-game-calendar=""
            {...rest}
        >
            {error ? (
                <div
                    role="alert"
                    className={cx(gameToneClassName, styles.notice)}
                    data-tone="ripe"
                >
                    {errorLabel}
                </div>
            ) : null}
            {isLoading && !selectedMonth ? (
                <div className={styles.status}>
                    <Spinner loadingLabel="Učitavanje kalendara" />
                    <span>{loadingLabel}</span>
                </div>
            ) : null}
            {!error && !isLoading && months.length === 0 && emptyLabel ? (
                <p className={styles.status}>{emptyLabel}</p>
            ) : null}
            {selectedMonth ? (
                <section
                    className={styles.month}
                    data-event-calendar-month={selectedMonth.key}
                >
                    <div className={styles.header}>
                        <GameMedallionButton
                            className={styles.navButton}
                            disabled={!canGoBack}
                            icon={<ArrowLeft className={styles.navGlyph} />}
                            label="Prethodni mjesec"
                            size="sm"
                            onClick={() => {
                                if (canGoBack) {
                                    setSelectedMonthKey(
                                        months[selectedMonthIndex - 1].key,
                                    );
                                }
                            }}
                        />
                        <p aria-live="polite" className={styles.title}>
                            {monthFormatter.format(selectedMonth.date)}
                            {isLoading ? (
                                <Spinner
                                    className={styles.titleSpinner}
                                    loadingLabel="Učitavanje kalendara"
                                />
                            ) : null}
                        </p>
                        <GameMedallionButton
                            className={styles.navButton}
                            disabled={!canGoForward}
                            icon={<ArrowRight className={styles.navGlyph} />}
                            label="Sljedeći mjesec"
                            size="sm"
                            onClick={() => {
                                if (canGoForward) {
                                    setSelectedMonthKey(
                                        months[selectedMonthIndex + 1].key,
                                    );
                                }
                            }}
                        />
                    </div>
                    <div aria-hidden className={styles.weekdays}>
                        {weekDays.map((weekDay) => (
                            <span className={styles.weekday} key={weekDay}>
                                {weekDay}
                            </span>
                        ))}
                    </div>
                    <div
                        className={cx(
                            styles.grid,
                            shownMonth.moved && gameSwapClassName,
                        )}
                        data-motion-direction={shownMonth.direction}
                        key={selectedMonth.key}
                        ref={gridRef}
                    >
                        {visibleDays.map((day, index) => (
                            <GameEventCalendarDayView
                                key={day.key}
                                // The first day starts the month in its
                                // weekday column; the rest follow it.
                                column={
                                    index === 0
                                        ? ((day.date.getDay() + 6) % 7) + 1
                                        : undefined
                                }
                                day={day}
                                isSelectable={isSelectableDay(day)}
                                isSelected={day.key === selectedDayKey}
                                isTabStop={day.key === tabStopDayKey}
                                isToday={day.key === todayKey}
                                onDateSelect={onDateSelect}
                                onDayKeyDown={handleDayKeyDown}
                                onFocusDay={setFocusedDayKey}
                                onKeepFocus={(key) => {
                                    keptFocusDayKey.current = key;
                                }}
                                takeKeptFocus={takeKeptFocus}
                            />
                        ))}
                    </div>
                    {legendItems.length > 0 || showTodayInLegend ? (
                        <ul
                            className={styles.legend}
                            data-game-calendar-legend=""
                        >
                            {legendItems.map((item) => (
                                <li
                                    className={styles.legendItem}
                                    key={item.tone}
                                >
                                    <span
                                        aria-hidden
                                        className={styles.marker}
                                        data-marker={item.tone}
                                    />
                                    {item.label}
                                </li>
                            ))}
                            {showTodayInLegend ? (
                                <li className={styles.legendItem}>
                                    <span
                                        aria-hidden
                                        className={styles.legendToday}
                                    />
                                    Danas
                                </li>
                            ) : null}
                        </ul>
                    ) : null}
                </section>
            ) : null}
        </div>
    );
}
