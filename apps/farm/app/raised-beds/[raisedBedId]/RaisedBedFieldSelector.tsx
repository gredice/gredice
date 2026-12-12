'use client';

import type { RaisedBedAddon } from '@gredice/js/operations';
import {
    Check,
    Close,
    Hourglass,
    Navigate,
    ShoppingCart,
    Sprout,
} from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { RaisedBedAddons } from '@gredice/ui/raisedBeds';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { BedLegend } from '../BedLegend';
import { PlantStatus } from '../PlantStatus';
import {
    bedIndicator,
    bedIndicators,
    type PlantPreview,
    plantStatusLabel,
    positionLabel,
} from '../plantPresentation';

const fieldIcons = {
    ready: Check,
    harvested: ShoppingCart,
    failed: Close,
    greenhouse: Sprout,
};

type FieldPlant = PlantPreview & {
    requestedStatus?: string;
    sowDate?: string;
    plantCount?: number | null;
};

export function RaisedBedFieldSelector({
    raisedBedId,
    positions,
    recordedPositions,
    plants,
    addons,
    initialPositions,
    filters,
    children,
}: {
    raisedBedId: number;
    positions: number[];
    recordedPositions: number[];
    plants: FieldPlant[];
    addons: RaisedBedAddon[];
    initialPositions: number[];
    filters: Record<string, string>;
    children?: ReactNode;
}) {
    const [selection, setSelection] = useState(initialPositions);
    const current =
        selection[0] ?? plants[0]?.positionNumbers[0] ?? recordedPositions[0];
    const occupants = plants.filter((plant) =>
        plant.positionNumbers.includes(current),
    );
    const footprint = new Set(
        occupants.flatMap((plant) => plant.positionNumbers),
    );
    return (
        <div className="grid min-w-0 gap-4 md:grid-cols-2 md:items-start">
            <div className="min-w-0 space-y-2">
                <section
                    className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1.5 dark:bg-border"
                    aria-label="Polja gredice"
                >
                    {positions.map((position) => {
                        const local = plants.filter((plant) =>
                            plant.positionNumbers.includes(position),
                        );
                        const plant = local[0];
                        const indicator = plant && bedIndicator(plant);
                        const Icon = indicator && fieldIcons[indicator];
                        const missing =
                            !plant && !recordedPositions.includes(position);
                        const selected = position === current;
                        const label = `Polje ${position} · ${missing ? 'Bez zapisa' : plant ? local.map((item) => `${item.name} · ${plantStatusLabel(item.status)}`).join(', ') : 'Prazno'}`;
                        return (
                            <button
                                key={position}
                                type="button"
                                aria-label={label}
                                aria-pressed={selected}
                                title={label}
                                disabled={missing}
                                className={cx(
                                    'relative flex h-[68px] min-w-0 flex-col items-center justify-end gap-0.5 rounded-[10px] pb-1.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-default sm:h-20',
                                    missing
                                        ? 'bg-[repeating-linear-gradient(135deg,transparent_0_4px,hsl(var(--card)/0.6)_4px_6px)]'
                                        : plant
                                          ? 'bg-card'
                                          : 'bg-background/65',
                                    (footprint.has(position) ||
                                        selection.includes(position)) &&
                                        'bg-secondary ring-1 ring-inset ring-green-700/40',
                                    selected &&
                                        'bg-amber-50 ring-2 ring-inset ring-primary dark:bg-amber-950',
                                )}
                                onClick={() => setSelection([position])}
                            >
                                <span className="absolute left-1.5 top-1 text-[11px] font-semibold text-muted-foreground sm:text-xs">
                                    {position}
                                </span>
                                {local.length > 1 ? (
                                    <span className="absolute right-1 top-1 rounded-md bg-muted px-1 text-[10px]">
                                        +{local.length - 1}
                                    </span>
                                ) : indicator && Icon ? (
                                    <span
                                        className={`absolute right-1 top-1 rounded-full p-0.5 text-white ${bedIndicators[indicator].badge}`}
                                    >
                                        <Icon className="size-3" aria-hidden />
                                    </span>
                                ) : null}
                                {plant ? (
                                    <PlantOrSortImage
                                        coverUrl={plant.coverUrl}
                                        width={44}
                                        height={44}
                                        alt={plant.crop}
                                        className="size-9 shrink-0 bg-transparent object-contain sm:size-11"
                                    />
                                ) : (
                                    !missing && (
                                        <span
                                            className="mb-2 size-4 rounded-full border border-dashed border-muted-foreground/50"
                                            aria-hidden
                                        />
                                    )
                                )}
                                <span
                                    className={cx(
                                        'w-full truncate px-1 text-[11px] font-medium sm:text-xs',
                                        !plant && 'text-muted-foreground',
                                    )}
                                >
                                    {plant?.crop ?? (missing ? '' : 'Prazno')}
                                </span>
                            </button>
                        );
                    })}
                </section>
                <div className="flex justify-center">
                    <BedLegend plants={plants} />
                </div>
            </div>
            <div className="min-w-0 space-y-4">
                {current != null && (
                    <section className="min-w-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="farm-section-title">
                                Polje {current}
                            </h2>
                            {occupants.length === 1 ? (
                                <PlantStatus status={occupants[0].status} />
                            ) : (
                                <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
                                    {occupants.length
                                        ? `Sadnje · ${occupants.length}`
                                        : 'Prazno'}
                                </span>
                            )}
                        </div>
                        {occupants.length > 0 && (
                            <div className="farm-list">
                                {occupants.map((plant) => (
                                    <Link
                                        key={plant.key}
                                        prefetch={false}
                                        href={{
                                            pathname:
                                                KnownPages.RaisedBed(
                                                    raisedBedId,
                                                ),
                                            query: {
                                                ...filters,
                                                fields: String(current),
                                                plant: plant.key,
                                            },
                                        }}
                                        className="block space-y-1 px-3 py-2 hover:bg-muted/60 sm:px-4 dark:hover:bg-field"
                                    >
                                        <div className="flex items-center gap-3">
                                            <PlantOrSortImage
                                                coverUrl={plant.coverUrl}
                                                width={56}
                                                height={56}
                                                alt={plant.name}
                                                className="size-12 shrink-0 bg-transparent object-contain sm:size-14"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-semibold [overflow-wrap:anywhere]">
                                                    {plant.name}
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    {[
                                                        plant.inGreenhouse
                                                            ? 'Staklenik'
                                                            : null,
                                                        plant.positionNumbers
                                                            .length > 1 ||
                                                        occupants.length > 1
                                                            ? positionLabel(
                                                                  plant.positionNumbers,
                                                              )
                                                            : null,
                                                        occupants.length > 1
                                                            ? plantStatusLabel(
                                                                  plant.status,
                                                              )
                                                            : null,
                                                        plant.sowDate
                                                            ? `Posijano ${plant.sowDate}`
                                                            : null,
                                                        plant.plantCount != null
                                                            ? `Broj biljaka · ${plant.plantCount}`
                                                            : null,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </p>
                                            </div>
                                            <Navigate
                                                className="size-4 shrink-0 text-muted-foreground"
                                                aria-hidden
                                            />
                                        </div>
                                        {plant.requestedStatus && (
                                            <p className="flex items-center gap-1 text-xs font-medium text-blue-900 dark:text-blue-200">
                                                <Hourglass
                                                    className="size-3.5 shrink-0"
                                                    aria-hidden
                                                />
                                                Zatražena promjena ·{' '}
                                                {plantStatusLabel(
                                                    plant.requestedStatus,
                                                )}
                                            </p>
                                        )}
                                    </Link>
                                ))}
                            </div>
                        )}
                        <RaisedBedAddons
                            addons={addons.filter(
                                (item) => item.scope !== 'raisedBed',
                            )}
                            position={current}
                            fieldCount={positions.length}
                        />
                    </section>
                )}
                <RaisedBedAddons
                    addons={addons}
                    fieldCount={positions.length}
                />
                {children}
            </div>
        </div>
    );
}
