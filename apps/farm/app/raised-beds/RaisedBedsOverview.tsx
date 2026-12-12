'use client';

import { Navigate, Sprout } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import Link from 'next/link';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { FarmViewPicker } from '../../components/FarmViewPicker';
import { bedCountLabel } from '../../components/raised-beds/bedCountLabel';
import { KnownPages } from '../../src/KnownPages';
import { BedDisclosure } from './BedDisclosure';
import { BedSearch } from './BedSearch';
import {
    matchesBed,
    matchesPlant,
    normalizeSearch,
    plantStatusLabel,
    positionLabel,
} from './plantPresentation';
import { RaisedBedsMap } from './RaisedBedsMap';
import type { getFieldPreviews } from './raisedBedFieldPreviews';
import { useBedFilters } from './useBedFilters';

export type BedOverview = {
    id: number;
    physicalId: string | null;
    name: string | null;
    fields: ReturnType<typeof getFieldPreviews>['fields'];
    taskCount?: number;
};

export function RaisedBedsOverview({
    raisedBeds,
    initialFilters = {},
    requestsUnavailable = false,
    tasksUnavailable = false,
}: {
    raisedBeds: BedOverview[];
    initialFilters?: Record<string, string>;
    requestsUnavailable?: boolean;
    tasksUnavailable?: boolean;
}) {
    const { filters, change } = useBedFilters(initialFilters);
    const view =
        filters.view === 'requests' || filters.view === 'list'
            ? filters.view
            : 'map';
    const query = normalizeSearch(filters.q ?? '');
    const results = raisedBeds
        .flatMap((bed) => {
            const match = matchesBed(bed.physicalId, bed.name, query);
            // Shared plantings appear once in the list even when they cover multiple cells.
            const plants = [
                ...new Map(
                    bed.fields.flatMap((field) =>
                        field.plants.map(
                            (plant) => [plant.key, plant] as const,
                        ),
                    ),
                ).values(),
            ];
            const matching = match
                ? plants
                : plants.filter((plant) => matchesPlant(plant, query));
            const requests = matching.filter((plant) => plant.requestedStatus);
            if (
                (!match && !matching.length) ||
                (view === 'requests' && !requests.length)
            )
                return [];
            return [
                {
                    bed,
                    matching,
                    requests,
                    ready: plants.filter((p) => p.status === 'ready').length,
                },
            ];
        })
        .sort((a, b) =>
            (b.bed.physicalId ?? '').localeCompare(
                a.bed.physicalId ?? '',
                'hr',
                { numeric: true },
            ),
        );
    const count = raisedBeds.length;
    return (
        <FarmPage>
            <FarmPageHeader
                title="Gredice"
                subtitle={bedCountLabel(count, {
                    one: 'aktivna gredica',
                    few: 'aktivne gredice',
                    other: 'aktivnih gredica',
                })}
                actions={
                    <FarmViewPicker
                        value={view}
                        options={[
                            { value: 'map', label: 'Karta', icon: 'grid' },
                            { value: 'list', label: 'Popis', icon: 'list' },
                            {
                                value: 'requests',
                                label: 'Zahtjevi',
                                icon: 'clipboard',
                            },
                        ]}
                        onValueChange={(value) =>
                            change('view', value === 'map' ? '' : value)
                        }
                    />
                }
            />

            {count > 0 && (
                <BedSearch
                    value={filters.q ?? ''}
                    onChange={(value) => change('q', value)}
                />
            )}
            {tasksUnavailable && view === 'map' && !query && (
                <p role="status" className="farm-empty">
                    Broj zadataka nije dostupan.
                </p>
            )}
            {view === 'requests' && requestsUnavailable ? (
                <p role="status" className="farm-empty">
                    Zahtjevi nisu dostupni. Osvježi stranicu.
                </p>
            ) : !results.length ? (
                <p role="status" className="farm-empty">
                    {!count
                        ? 'Nema aktivnih gredica s fizičkim brojem.'
                        : view === 'requests'
                          ? 'Nema zahtjeva za promjenu.'
                          : 'Nema rezultata.'}
                </p>
            ) : view === 'map' && !query ? (
                <RaisedBedsMap
                    raisedBeds={raisedBeds}
                    hideTaskCount={tasksUnavailable}
                />
            ) : view === 'requests' ? (
                <section className="space-y-3">
                    <h2 className="farm-section-title flex items-center justify-between gap-2">
                        Zahtjevi za promjenu{' '}
                        <span className="rounded-md bg-muted px-2 py-1 text-xs">
                            {results.reduce(
                                (sum, item) => sum + item.requests.length,
                                0,
                            )}
                        </span>
                    </h2>
                    {results.map(({ bed, requests }) => (
                        <BedDisclosure
                            key={bed.id}
                            title={`Gredica ${bed.physicalId}`}
                            count={requests.length}
                        >
                            {requests.map((plant) => (
                                <Link
                                    key={plant.key}
                                    prefetch={false}
                                    href={{
                                        pathname: KnownPages.RaisedBed(bed.id),
                                        query: {
                                            ...filters,
                                            plant: plant.key,
                                            fields: plant.positionNumbers.join(
                                                ',',
                                            ),
                                        },
                                    }}
                                    className="flex items-center gap-3 border-t px-3 py-2 sm:px-4 hover:bg-muted/60 dark:hover:bg-field"
                                >
                                    <PlantOrSortImage
                                        coverUrl={plant.coverUrl}
                                        width={56}
                                        height={56}
                                        alt={plant.name}
                                        className="size-12 shrink-0 rounded-xl bg-transparent object-contain sm:size-14"
                                    />
                                    <div className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
                                        {positionLabel(plant.positionNumbers)} ·{' '}
                                        {plant.name}
                                        <p className="mt-1 text-xs font-medium text-blue-900 dark:text-blue-200">
                                            {plantStatusLabel(plant.status)} →{' '}
                                            {plantStatusLabel(
                                                plant.requestedStatus,
                                            )}
                                        </p>
                                    </div>
                                    <Navigate
                                        className="size-4 shrink-0 text-muted-foreground"
                                        aria-hidden
                                    />
                                </Link>
                            ))}
                        </BedDisclosure>
                    ))}
                </section>
            ) : (
                <section className="space-y-2">
                    <h2 className="farm-section-title">
                        {query ? 'Rezultati' : 'Po broju gredice'} ·{' '}
                        {results.length}
                    </h2>
                    <div className="farm-list">
                        {results.map(({ bed, matching, ready }) => {
                            const first = matching[0];
                            return (
                                <Link
                                    key={bed.id}
                                    prefetch={false}
                                    href={{
                                        pathname: KnownPages.RaisedBed(bed.id),
                                        query: {
                                            ...filters,
                                            ...(query && first
                                                ? {
                                                      fields: first.positionNumbers.join(
                                                          ',',
                                                      ),
                                                  }
                                                : {}),
                                        },
                                    }}
                                    className="flex min-h-18 items-center gap-3 px-3 py-2 sm:px-4 hover:bg-muted/60 dark:hover:bg-field"
                                >
                                    {first ? (
                                        <PlantOrSortImage
                                            coverUrl={first.coverUrl}
                                            width={56}
                                            height={56}
                                            alt={first.name}
                                            className="size-12 shrink-0 rounded-xl bg-transparent object-contain sm:size-14"
                                        />
                                    ) : (
                                        <Sprout
                                            className="size-12 text-muted-foreground"
                                            aria-hidden
                                        />
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold">
                                            Gredica {bed.physicalId}
                                        </p>
                                        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                                            {query && first
                                                ? first.name
                                                : bed.name ||
                                                  `Polja sa sadnjom · ${bed.fields.filter((field) => field.plants.length).length}`}
                                        </p>
                                    </div>
                                    {ready > 0 && (
                                        <span className="shrink-0 rounded-md bg-green-100 px-1.5 py-1 text-[11px] font-medium text-green-900 dark:bg-green-900/50 dark:text-green-200">
                                            {ready} za berbu
                                        </span>
                                    )}
                                    <Navigate
                                        className="size-4 shrink-0 text-muted-foreground"
                                        aria-hidden
                                    />
                                </Link>
                            );
                        })}
                    </div>
                </section>
            )}
        </FarmPage>
    );
}
