'use client';

import { Down } from '@gredice/ui/icons';
import { Tabs, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { cx } from '@gredice/ui/utils';
import { useMemo } from 'react';
import { Card } from '../../components/shared/Card';
import {
    calendarActivities,
    calendarMonthNames,
    calendarMonthShortNames,
    seasonActivities,
    seasonActivity,
} from '../../lib/plants/calendarActivities';
import { filterPlantArchive } from './plantArchiveFilter';
import type { PlantCatalogueItem } from './plantCatalogue';
import {
    formatPlantCount,
    parsePlantSeasonActivity,
    plantArchiveMonths,
    plantSeasonMonthCounts,
} from './plantSeason';
import {
    type PlantArchiveFilterDefaults,
    usePlantArchiveFilters,
} from './usePlantArchiveFilters';

export function PlantsMonthChart({
    className,
    filters,
    plants,
    view,
}: {
    className?: string;
    filters: PlantArchiveFilterDefaults;
    plants: PlantCatalogueItem[];
    view: 'kalendar' | 'popis';
}) {
    const { activity, month, search, setActivity, setMonthFilter } =
        usePlantArchiveFilters(filters);
    const counts = useMemo(
        () =>
            plantSeasonMonthCounts(
                filterPlantArchive(plants, { activity, month: null, search })
                    .searched,
                activity,
            ),
        [activity, plants, search],
    );
    const maxCount = Math.max(1, ...counts);
    const selected = seasonActivity(activity);
    const extra = activity !== 'sijanje' && activity !== 'berba';
    const activeLabel = selected.singleActivity
        ? calendarActivities[selected.singleActivity].shortName
        : selected.name;

    return (
        <Card className={cx('flex flex-col gap-4 p-4 md:p-5', className)}>
            <form
                method="get"
                action={
                    view === 'kalendar'
                        ? '/biljke#tablica'
                        : '/biljke#popis-biljaka'
                }
                className="flex flex-wrap items-center gap-2"
            >
                <h2 className="sr-only">{selected.name} po mjesecima</h2>
                <Tabs
                    className="[@media(scripting:none)]:hidden"
                    value={activity}
                    onValueChange={(value) =>
                        setActivity(parsePlantSeasonActivity(value))
                    }
                >
                    <TabsList aria-label="Radnja po mjesecima">
                        <TabsTrigger className="max-sm:px-2" value="sijanje">
                            Sijanje
                        </TabsTrigger>
                        <TabsTrigger className="max-sm:px-2" value="berba">
                            Berba
                        </TabsTrigger>
                        {extra && (
                            <TabsTrigger
                                className="max-sm:px-2"
                                value={activity}
                            >
                                {activeLabel}
                            </TabsTrigger>
                        )}
                    </TabsList>
                </Tabs>
                <span
                    aria-hidden
                    className="hidden font-semibold sm:inline [@media(scripting:none)]:hidden"
                >
                    po mjesecima
                </span>
                {view === 'kalendar' && (
                    <input type="hidden" name="pregled" value={view} />
                )}
                {search && (
                    <input type="hidden" name="pretraga" value={search} />
                )}
                <div className="relative ml-auto rounded-lg focus-within:ring-2 focus-within:ring-ring [@media(scripting:none)]:ml-0">
                    <span
                        aria-hidden
                        className="inline-flex min-h-9 items-center gap-1 px-2 text-sm font-medium [@media(scripting:none)]:hidden"
                    >
                        Više <Down className="size-4" />
                    </span>
                    <select
                        className="absolute inset-0 size-full cursor-pointer opacity-0 [@media(scripting:none)]:static [@media(scripting:none)]:h-10 [@media(scripting:none)]:rounded-md [@media(scripting:none)]:border [@media(scripting:none)]:bg-card [@media(scripting:none)]:px-2 [@media(scripting:none)]:opacity-100"
                        aria-label="Više radnji"
                        name="aktivnost"
                        title="Više radnji"
                        value={activity}
                        onChange={(event) =>
                            setActivity(
                                parsePlantSeasonActivity(event.target.value),
                            )
                        }
                    >
                        {seasonActivities.map(({ filter, name }) => (
                            <option key={filter} value={filter}>
                                {name}
                            </option>
                        ))}
                    </select>
                </div>
                <noscript>
                    <select
                        aria-label="Mjesec"
                        name="mjesec"
                        defaultValue={month ?? ''}
                        className="h-10 rounded-md border bg-card px-2"
                    >
                        <option value="">Svi mjeseci</option>
                        {calendarMonthNames.map((name, index) => (
                            <option key={name} value={index + 1}>
                                {name}
                            </option>
                        ))}
                    </select>
                    <button
                        className="ml-2 rounded-md border px-3 py-2"
                        type="submit"
                    >
                        Prikaži
                    </button>
                </noscript>
            </form>
            <div className="grid min-h-36 flex-1 grid-cols-12 grid-rows-[minmax(0,1fr)] gap-0.5 sm:gap-1">
                {plantArchiveMonths.map((chartMonth, index) => {
                    const count = counts[index] ?? 0;
                    const isCurrent = chartMonth === filters.currentMonth;
                    const isSelected = chartMonth === month;
                    const shortName = calendarMonthShortNames[index] ?? '';
                    return (
                        <button
                            key={chartMonth}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                                setMonthFilter(isSelected ? null : chartMonth)
                            }
                            className={cx(
                                'relative flex min-w-0 flex-col items-center gap-1.5 rounded-lg border-2 border-transparent px-0.5 pt-2 pb-1 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                                isCurrent &&
                                    'bg-green-100/80 hover:bg-green-100 dark:bg-green-950/50',
                                isSelected && 'border-foreground',
                            )}
                        >
                            {/* The name comes from the content (WCAG 2.5.3):
                                full month, "sada", then the count. Short and
                                one-letter month labels stay visual only. */}
                            <span
                                aria-hidden
                                className="text-xs font-semibold tabular-nums text-muted-foreground"
                            >
                                {count}
                            </span>
                            <span className="flex min-h-14 w-full flex-1 items-end justify-center">
                                {/* The 4% floor keeps small counts visible; empty months get no bar. */}
                                {count > 0 && (
                                    <span
                                        className={cx(
                                            'w-3/4 max-w-10 rounded-t-md rounded-b-sm',
                                            selected.color,
                                            month !== null &&
                                                !isSelected &&
                                                'opacity-40',
                                        )}
                                        style={{
                                            height: `${Math.max(4, Math.round((count / maxCount) * 100))}%`,
                                        }}
                                    />
                                )}
                            </span>
                            <span
                                className={cx(
                                    'text-xs sm:text-sm',
                                    isCurrent
                                        ? 'font-bold text-green-800 dark:text-green-400'
                                        : 'font-medium',
                                )}
                            >
                                <span aria-hidden className="sm:hidden">
                                    {shortName.charAt(0)}
                                </span>
                                <span aria-hidden className="hidden sm:inline">
                                    {shortName}
                                </span>
                                <span className="sr-only">
                                    {calendarMonthNames[index]}
                                    {isCurrent ? ',' : ''}
                                </span>
                            </span>
                            <span className="h-3.5 text-[10px] font-bold uppercase leading-3.5 tracking-wide text-green-800 dark:text-green-400">
                                {isCurrent ? 'sada' : ''}
                            </span>
                            <span className="sr-only">
                                {`– ${formatPlantCount(count)} (${selected.name})`}
                            </span>
                        </button>
                    );
                })}
            </div>
        </Card>
    );
}
