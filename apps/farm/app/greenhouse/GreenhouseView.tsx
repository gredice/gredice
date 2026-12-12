'use client';

import { Navigate } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import Link from 'next/link';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { FarmViewPicker } from '../../components/FarmViewPicker';
import { bedCountLabel } from '../../components/raised-beds/bedCountLabel';
import { KnownPages } from '../../src/KnownPages';
import { BedSearch } from '../raised-beds/BedSearch';
import { PlantStatus } from '../raised-beds/PlantStatus';
import {
    matchesBed,
    matchesPlant,
    normalizeSearch,
    type PlantPreview,
    plantStatusLabel,
    positionLabel,
} from '../raised-beds/plantPresentation';
import { useBedFilters } from '../raised-beds/useBedFilters';
import { formatDayCount } from './greenhouseModel';

type GreenhouseItem = PlantPreview & {
    bedId: number;
    physicalId: string | null;
    bedName: string | null;
    hasSproutedDate: boolean;
    days: number | null;
    transplant: boolean;
};
const statuses = ['new', 'planned', 'pendingVerification', 'sowed', 'sprouted'];

export function GreenhouseView({
    items,
    initialFilters = {},
    tasksUnavailable = false,
}: {
    items: GreenhouseItem[];
    initialFilters?: Record<string, string>;
    tasksUnavailable?: boolean;
}) {
    const { filters, change } = useBedFilters(initialFilters);
    const byBed = filters.view === 'bed';
    const query = normalizeSearch(filters.q ?? '');
    const newest = filters.order === 'newest';
    const status = filters.status ?? '';
    const filtered = items
        .filter((item) => {
            if (
                !matchesBed(item.physicalId, item.bedName, query) &&
                !matchesPlant(item, query)
            )
                return false;
            if (status === 'noDate') return !item.hasSproutedDate;
            if (status === 'transplant') return item.transplant;
            return !status || status === item.status;
        })
        .sort((a, b) => {
            if (a.days === null) return b.days === null ? 0 : 1;
            if (b.days === null) return -1;
            return newest ? a.days - b.days : b.days - a.days;
        });
    const groups = Map.groupBy(filtered, (item) =>
        byBed ? String(item.bedId) : item.crop,
    );
    return (
        <FarmPage>
            <FarmPageHeader
                title="Staklenik"
                subtitle={
                    <span aria-live="polite">
                        {filtered.length === items.length
                            ? bedCountLabel(items.length, {
                                  one: 'sadnja',
                                  few: 'sadnje',
                                  other: 'sadnji',
                              })
                            : `${filtered.length} od ${items.length}`}
                    </span>
                }
                actions={
                    <FarmViewPicker
                        value={byBed ? 'bed' : 'crop'}
                        options={[
                            {
                                value: 'crop',
                                label: 'Po biljci',
                                icon: 'sprout',
                            },
                            { value: 'bed', label: 'Po gredici', icon: 'grid' },
                        ]}
                        onValueChange={(value) =>
                            change('view', value === 'crop' ? '' : value)
                        }
                    />
                }
            />

            {tasksUnavailable && (
                <p role="status" className="farm-empty">
                    Raspored presađivanja nije dostupan.
                </p>
            )}
            {items.length > 0 && (
                <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto] md:gap-3">
                    <BedSearch
                        value={filters.q ?? ''}
                        onChange={(value) => change('q', value)}
                    />
                    <div className="grid grid-cols-2 gap-2 max-[359px]:grid-cols-1 md:w-[24rem]">
                        <select
                            aria-label="Stanje"
                            className="farm-field cursor-pointer px-2 max-sm:text-sm"
                            value={status}
                            onChange={(event) =>
                                change('status', event.target.value)
                            }
                        >
                            <option value="">Sva stanja</option>
                            <option value="noDate">Bez datuma klijanja</option>
                            <option value="transplant">Presađivanje</option>
                            {statuses.map((value) => (
                                <option key={value} value={value}>
                                    {plantStatusLabel(value)}
                                </option>
                            ))}
                        </select>
                        <select
                            aria-label="Redoslijed"
                            className="farm-field cursor-pointer px-2 max-sm:text-sm"
                            value={newest ? 'newest' : ''}
                            onChange={(event) =>
                                change('order', event.target.value)
                            }
                        >
                            <option value="">Najstarije prvo</option>
                            <option value="newest">Najnovije prvo</option>
                        </select>
                    </div>
                </div>
            )}
            {!filtered.length && (
                <p role="status" className="farm-empty">
                    {items.length
                        ? 'Nema rezultata.'
                        : 'Trenutno nema biljaka u stakleniku.'}
                </p>
            )}
            {[...groups].map(([key, group]) => {
                const first = group[0];
                return (
                    <section key={key} className="space-y-2">
                        <h2 className="farm-section-title flex min-w-0 items-center justify-between gap-2 [overflow-wrap:anywhere]">
                            {byBed ? (
                                <Link
                                    className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline"
                                    prefetch={false}
                                    href={{
                                        pathname: KnownPages.RaisedBed(
                                            first.bedId,
                                        ),
                                        query: {
                                            ...filters,
                                            from: 'greenhouse',
                                        },
                                    }}
                                >
                                    Gredica {first.physicalId ?? first.bedId}
                                    <Navigate
                                        className="size-4 shrink-0"
                                        aria-hidden
                                    />
                                </Link>
                            ) : (
                                first.crop
                            )}
                            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-primary">
                                {group.length}
                            </span>
                        </h2>
                        <div className="farm-list">
                            {group.map((item) => (
                                <Link
                                    key={item.key}
                                    prefetch={false}
                                    href={{
                                        pathname: KnownPages.RaisedBed(
                                            item.bedId,
                                        ),
                                        query: {
                                            ...filters,
                                            from: 'greenhouse',
                                            plant: item.key,
                                            fields: item.positionNumbers.join(
                                                ',',
                                            ),
                                        },
                                    }}
                                    className="flex min-h-19 items-center gap-2 px-2 py-2 hover:bg-muted/60 dark:hover:bg-field sm:gap-3 sm:px-4"
                                >
                                    <PlantOrSortImage
                                        coverUrl={item.coverUrl}
                                        width={56}
                                        height={56}
                                        alt={item.crop}
                                        className="size-12 shrink-0 rounded-xl bg-transparent object-contain sm:size-14"
                                    />
                                    <div className="min-w-0 flex-1 space-y-0.5 [overflow-wrap:anywhere]">
                                        <p className="text-sm font-semibold leading-tight">
                                            {byBed
                                                ? item.crop
                                                : `Gredica ${item.physicalId ?? item.bedId}`}{' '}
                                            ·{' '}
                                            {positionLabel(
                                                item.positionNumbers,
                                            )}
                                        </p>
                                        <p className="text-xs leading-tight text-muted-foreground">
                                            {item.name}
                                        </p>
                                        <p className="text-xs leading-tight text-muted-foreground">
                                            {item.days != null
                                                ? `${formatDayCount(item.days)} od sijanja`
                                                : 'Bez datuma sijanja'}
                                        </p>
                                    </div>
                                    <div className="flex max-w-[33%] flex-col items-end gap-1 text-right text-[11px] font-semibold [overflow-wrap:anywhere] sm:text-xs">
                                        <PlantStatus status={item.status} />
                                        {item.transplant && (
                                            <span className="rounded-md bg-blue-100 px-1.5 py-1 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200">
                                                Presađivanje
                                            </span>
                                        )}
                                    </div>
                                    <Navigate
                                        className="size-4 shrink-0 text-muted-foreground"
                                        aria-hidden
                                    />
                                </Link>
                            ))}
                        </div>
                    </section>
                );
            })}
        </FarmPage>
    );
}
