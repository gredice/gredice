'use client';

import { Chip } from '@gredice/ui/Chip';
import { MapPin } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { PlantsCalendarGuide } from '../../app/biljke/PlantsCalendarGuide';
import type { PlantCatalogueItem } from '../../app/biljke/plantCatalogue';
import {
    type CalendarActivity,
    calendarActivities,
    calendarActivityKeys,
    calendarMonthNames,
    calendarMonthShortNames,
} from '../../lib/plants/calendarActivities';
import { calendarRegion } from '../../lib/plants/regionalCalendar';
import { RegionalCalendarRow } from './RegionalCalendarRow';

/** Each row exposes the selected periods to screen readers alongside the chart. */
export function RegionalCalendarTable({
    plants,
    activity,
    currentMonth,
    selectedMonth,
}: {
    plants: PlantCatalogueItem[];
    activity?: CalendarActivity;
    currentMonth: number;
    selectedMonth: number | null;
}) {
    const [hidden, setHidden] = useState<CalendarActivity[]>([]);
    const activities = activity ? [activity] : calendarActivityKeys;
    const visible = activity
        ? activities
        : activities.filter((key) => !hidden.includes(key));
    const toggle = (key: CalendarActivity) =>
        setHidden((current) =>
            current.includes(key)
                ? current.filter((value) => value !== key)
                : [...current, key],
        );

    return (
        <div className="text-sm">
            <div className="grid grid-cols-[1fr_auto] items-center gap-x-1.5 gap-y-2 border-b p-3 sm:gap-x-2 lg:grid-cols-[1fr_auto_auto]">
                <div className="col-span-full flex flex-wrap items-center gap-1.5 lg:col-span-1">
                    {activities.map((key) => {
                        const pressed = visible.includes(key);
                        return (
                            <Chip
                                key={key}
                                variant="outlined"
                                aria-pressed={activity ? undefined : pressed}
                                disabled={
                                    !activity && pressed && visible.length === 1
                                }
                                onClick={
                                    activity ? undefined : () => toggle(key)
                                }
                            >
                                <span
                                    aria-hidden
                                    className={cx(
                                        'h-1.5 w-4 rounded-full',
                                        pressed
                                            ? calendarActivities[key].color
                                            : 'bg-tertiary',
                                    )}
                                />
                                {calendarActivities[key].shortName}
                            </Chip>
                        );
                    })}
                </div>
                <Chip
                    color="primary"
                    variant="soft"
                    size="sm"
                    className="min-h-7 justify-self-end whitespace-nowrap"
                    aria-current="true"
                >
                    <MapPin aria-hidden className="size-3.5" />
                    {calendarRegion}
                </Chip>
                <PlantsCalendarGuide />
            </div>
            <section
                aria-label="Kalendar po mjesecima"
                // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the wide month table.
                tabIndex={0}
                className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
                <div className="relative min-w-[39rem] md:min-w-[56rem]">
                    <div
                        aria-hidden
                        className="pointer-events-none absolute inset-y-0 right-0 left-36 grid grid-cols-12 md:left-64"
                    >
                        {calendarMonthShortNames.map((name, index) => (
                            <span
                                key={name}
                                className={cx(
                                    'border-l',
                                    index + 1 === currentMonth &&
                                        'bg-green-600/10',
                                    index + 1 === selectedMonth &&
                                        'bg-primary/10 ring-1 ring-inset ring-primary/40',
                                )}
                            />
                        ))}
                    </div>
                    <table className="w-full table-fixed text-left">
                        <caption className="sr-only">
                            Kalendar uzgoja za kontinentalnu Hrvatsku
                        </caption>
                        <thead>
                            <tr className="border-b text-xs">
                                <th
                                    scope="col"
                                    className="sticky left-0 z-10 w-36 border-r bg-card px-2 py-2.5 md:w-64 md:px-4"
                                >
                                    Biljka
                                </th>
                                <th scope="col" className="p-0">
                                    <span className="sr-only">Termini</span>
                                    <span
                                        aria-hidden
                                        className="grid grid-cols-12 text-center"
                                    >
                                        {calendarMonthShortNames.map(
                                            (name, index) => (
                                                <span
                                                    key={name}
                                                    title={
                                                        calendarMonthNames[
                                                            index
                                                        ]
                                                    }
                                                    className={cx(
                                                        'py-2.5',
                                                        index + 1 ===
                                                            currentMonth ||
                                                            index + 1 ===
                                                                selectedMonth
                                                            ? 'font-bold text-green-800 dark:text-green-400'
                                                            : 'font-medium',
                                                    )}
                                                >
                                                    {name}
                                                </span>
                                            ),
                                        )}
                                    </span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {plants.map((plant) => (
                                <RegionalCalendarRow
                                    key={plant.id}
                                    plant={plant}
                                    currentMonth={currentMonth}
                                    activities={visible}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
