'use client';

import Link from 'next/link';
import { RegionalCalendarTable } from '../../components/plants/RegionalCalendarTable';
import { seasonActivity } from '../../lib/plants/calendarActivities';
import { KnownPages } from '../../src/KnownPages';
import { filterPlantArchive } from './plantArchiveFilter';
import type { PlantCatalogueItem } from './plantCatalogue';
import {
    type PlantArchiveFilterDefaults,
    usePlantArchiveFilters,
} from './usePlantArchiveFilters';

export function PlantsCalendar({
    filters,
    plants,
}: {
    filters: PlantArchiveFilterDefaults;
    plants: PlantCatalogueItem[];
}) {
    const { activity, clearFilters, month, search } =
        usePlantArchiveFilters(filters);
    const { filtered } = filterPlantArchive(plants, {
        activity,
        month,
        search,
    });
    const selected = seasonActivity(activity);

    return (
        <section
            id="tablica"
            className="scroll-mt-24 text-sm"
            aria-labelledby="calendar-title"
        >
            <h2 id="calendar-title" className="sr-only">
                Kalendar sjetve i sadnje
            </h2>
            {filtered.length === 0 ? (
                <div className="space-y-2 py-6 text-center">
                    <p>
                        {month || selected.singleActivity
                            ? 'Nema biljaka za ovaj odabir.'
                            : 'Nema rezultata pretrage.'}
                    </p>
                    <Link
                        href={KnownPages.SowingCalendar}
                        onNavigate={(event) => {
                            event.preventDefault();
                            clearFilters();
                        }}
                        className="underline"
                    >
                        Prikaži sve biljke
                    </Link>
                </div>
            ) : (
                <RegionalCalendarTable
                    plants={filtered}
                    currentMonth={filters.currentMonth}
                    selectedMonth={month}
                    activity={selected.singleActivity}
                />
            )}
        </section>
    );
}
