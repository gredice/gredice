'use client';

import type { EventCalendarEntry } from '@gredice/ui/EventCalendar';
import { GameWaterIcon } from '@gredice/ui/GameIcons';
import {
    GameEventCalendar,
    type GameEventCalendarLegend,
} from '../../shared-ui/game-calendar/GameEventCalendar';
import {
    toWateringEventCalendarEntry,
    type WateringCalendarEntry,
} from './wateringCalendarModel';

const sourceLabels = {
    cart: 'U košari',
    completed: 'Obavljeno',
    preview: 'Novi termin',
    scheduled: 'Zakazano',
} satisfies Record<WateringCalendarEntry['source'], string>;

/** The new slot is the picked day itself, so the legend leaves it out. */
const calendarLegend = {
    completed: sourceLabels.completed,
    scheduled: sourceLabels.scheduled,
    cart: sourceLabels.cart,
} satisfies GameEventCalendarLegend;

function entryMeta(entry: WateringCalendarEntry) {
    return sourceLabels[entry.source];
}

function toEventCalendarEntry(
    entry: WateringCalendarEntry,
    referenceDate: Date,
): EventCalendarEntry {
    const calendarEntry = toWateringEventCalendarEntry(entry, referenceDate);

    return {
        ...calendarEntry,
        meta: entryMeta(entry),
        visual: <GameWaterIcon aria-hidden className="size-5 shrink-0" />,
    };
}

export function WateringOperationsCalendar({
    className,
    entries,
    error,
    isLoading,
    maxSelectableDate,
    minSelectableDate,
    onDateSelect,
    referenceDate,
    selectedDate,
    visibleFrom,
    visibleTo,
}: {
    className?: string;
    entries: WateringCalendarEntry[];
    error?: boolean;
    isLoading?: boolean;
    maxSelectableDate?: Date;
    minSelectableDate?: Date;
    onDateSelect?: (date: Date) => void;
    referenceDate?: Date;
    selectedDate?: Date | null;
    visibleFrom?: Date;
    visibleTo?: Date;
}) {
    const resolvedReferenceDate = referenceDate ?? new Date();

    return (
        <GameEventCalendar
            accent="blue"
            className={className}
            data-watering-calendar
            emptyLabel="Još nema zabilježenih zalijevanja."
            entries={entries.map((entry) =>
                toEventCalendarEntry(entry, resolvedReferenceDate),
            )}
            error={error}
            errorLabel="Kalendar zalijevanja nije dostupan."
            isLoading={isLoading}
            legend={calendarLegend}
            maxSelectableDate={maxSelectableDate}
            minSelectableDate={minSelectableDate}
            onDateSelect={onDateSelect}
            referenceDate={resolvedReferenceDate}
            selectedDate={selectedDate}
            visibleFrom={visibleFrom}
            visibleTo={visibleTo}
        />
    );
}
