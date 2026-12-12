'use client';

import type { EntityStandardized } from '@gredice/storage';
import { Navigate } from '@gredice/ui/icons';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage } from '@gredice/ui/plants';
import Link from 'next/link';
import { useMemo } from 'react';
import { FarmSearch } from '../components/FarmSearch';
import {
    getOperationLabel,
    getOperationSearchText,
} from './operations/operationUtils';
import {
    getPlantSortLabel,
    getPlantSortSearchText,
    normalizePlantSearchText,
} from './plants/plantUtils';
import { useHandbookSearch } from './useHandbookSearch';

export function FarmHandbook({
    kind,
    items,
}: {
    kind: 'plants' | 'operations';
    items: EntityStandardized[];
}) {
    const { query, setQuery, remember } = useHandbookSearch(kind);
    const plants = kind === 'plants';
    const normalized = normalizePlantSearchText(query);
    const entries = useMemo(
        () =>
            items
                .map((item) => ({
                    item,
                    label: plants
                        ? getPlantSortLabel(item)
                        : getOperationLabel(item),
                    searchText: plants
                        ? getPlantSortSearchText(item)
                        : normalizePlantSearchText(
                              getOperationSearchText(item),
                          ),
                }))
                .sort((a, b) =>
                    a.label.localeCompare(b.label, 'hr', { numeric: true }),
                ),
        [items, plants],
    );
    const filtered = normalized
        ? entries.filter((entry) => entry.searchText.includes(normalized))
        : entries;
    if (!entries.length) {
        return (
            <p className="farm-empty" role="status">
                {plants
                    ? 'Trenutačno nema dostupnih sorti biljaka.'
                    : 'Trenutačno nema dostupnih radnji.'}
            </p>
        );
    }

    return (
        <div className="space-y-4">
            <FarmSearch
                label={plants ? 'Pretraži biljke' : 'Pretraži radnje'}
                value={query}
                onChange={setQuery}
            />
            {filtered.length ? (
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {filtered.map(({ item, label }) => (
                        <li key={item.id} className="min-w-0">
                            <Link
                                onNavigate={remember}
                                href={
                                    plants
                                        ? `/plants/${item.id}`
                                        : `/operations/${item.id}`
                                }
                                aria-label={`Otvori detalje ${plants ? 'sorte' : 'radnje'} ${label}`}
                                className="farm-panel flex h-full items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring max-[359px]:px-2"
                            >
                                {plants ? (
                                    <PlantOrSortImage
                                        plantSort={item}
                                        width={64}
                                        height={64}
                                        className="size-16 shrink-0 object-contain max-[359px]:size-[3.25rem]"
                                    />
                                ) : (
                                    <OperationImage
                                        operation={item}
                                        className="size-16 shrink-0 object-contain max-[359px]:size-[3.25rem]"
                                        size={64}
                                    />
                                )}
                                <span className="min-w-0 grow text-sm font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]">
                                    {label}
                                </span>
                                <Navigate
                                    aria-hidden
                                    className="size-4 shrink-0 text-muted-foreground"
                                />
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="farm-empty flex flex-wrap items-center justify-between gap-2">
                    <p role="status">
                        {plants
                            ? 'Nema biljaka za prikaz.'
                            : 'Nema radnji za prikaz.'}
                    </p>
                    <button
                        className="farm-action"
                        type="button"
                        onClick={() => setQuery('')}
                    >
                        Prikaži sve
                    </button>
                </div>
            )}
        </div>
    );
}
