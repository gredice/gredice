import { Sprout } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { KnownPages } from '../../src/KnownPages';
import { BedLegend } from './BedLegend';
import {
    bedIndicator,
    bedIndicators,
    plantStatusLabel,
} from './plantPresentation';
import type { BedOverview } from './RaisedBedsOverview';
import { getRaisedBedPhysicalLayout } from './raisedBedPhysicalLayout';

export function RaisedBedsMap({
    raisedBeds,
    hideTaskCount,
}: {
    raisedBeds: BedOverview[];
    hideTaskCount: boolean;
}) {
    const { slots, rowCount } = getRaisedBedPhysicalLayout(raisedBeds);
    const present = new Set(slots.map((slot) => slot.key));
    const maxPosition = Math.max(
        ...raisedBeds.map((bed) =>
            present.has(`position-${bed.physicalId}`)
                ? Number(bed.physicalId)
                : 0,
        ),
    );
    // Keep sparse identifiers positioned by CSS without allocating an unbounded array of placeholders.
    const positions =
        maxPosition <= 1000
            ? Array.from({ length: maxPosition }, (_, i) => i + 1)
            : [];
    return (
        <div className="space-y-2">
            <BedLegend />
            <section
                className="grid grid-cols-3 auto-rows-fr gap-1.5 sm:gap-3"
                aria-label="Raspored gredica"
                style={{
                    gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))`,
                }}
            >
                {positions
                    .filter((position) => !present.has(`position-${position}`))
                    .map((position) => (
                        <div
                            key={position}
                            title={`Nema aktivne gredice na mjestu ${position}`}
                            className="flex items-center justify-center rounded-2xl border border-dashed bg-[repeating-linear-gradient(135deg,transparent_0_5px,hsl(var(--border)/0.28)_5px_6px)] text-xs font-semibold text-muted-foreground"
                            style={{
                                gridRow:
                                    rowCount - Math.floor((position - 1) / 3),
                                gridColumn: 3 - ((position - 1) % 3),
                            }}
                        >
                            {position}
                        </div>
                    ))}
                {slots.map((slot) => (
                    <div
                        key={slot.key}
                        className="min-w-0 space-y-2"
                        style={{ gridRow: slot.row, gridColumn: slot.column }}
                    >
                        {slot.beds.map((bed) => {
                            const count = bed.fields.filter(
                                (field) => field.plants.length,
                            ).length;
                            const tasks = hideTaskCount
                                ? 0
                                : (bed.taskCount ?? 0);
                            return (
                                <Link
                                    key={bed.id}
                                    href={KnownPages.RaisedBed(bed.id)}
                                    prefetch={false}
                                    aria-label={`Gredica ${bed.physicalId}: ${bed.name || 'Bez naziva'} · Polja sa sadnjom: ${count}${tasks ? ` · Zadaci: ${tasks}` : ''}`}
                                    className="farm-panel block p-1.5 hover:border-primary focus-visible:ring-2 focus-visible:ring-ring sm:p-2"
                                >
                                    <h2 className="mb-1 flex min-w-0 items-center justify-between gap-0.5 px-0.5 font-bold">
                                        <span className="truncate">
                                            {bed.physicalId}
                                        </span>
                                        {tasks > 0 && (
                                            <span
                                                className="rounded-md bg-muted px-1 text-[11px] font-semibold text-primary dark:bg-field"
                                                title={`Zadaci · ${tasks}`}
                                            >
                                                {tasks}
                                            </span>
                                        )}
                                        <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-green-900 dark:text-green-200">
                                            <Sprout
                                                className="size-3.5"
                                                aria-hidden
                                            />
                                            {count}
                                        </span>
                                    </h2>
                                    <div className="grid auto-rows-fr grid-cols-3 gap-0.5">
                                        {bed.fields.map((field) => {
                                            const plant = field.plants[0];
                                            const indicator =
                                                plant && bedIndicator(plant);
                                            const label = `Polje ${field.position}${field.missing ? ' bez zapisa' : plant ? ` · ${field.plants.map((p) => `${p.name} · ${plantStatusLabel(p.status)}`).join(', ')}` : ' prazno'}`;
                                            return (
                                                <div
                                                    key={field.position}
                                                    title={label}
                                                    className={cx(
                                                        'relative flex h-[clamp(20px,6.1vw,42px)] items-center justify-center overflow-hidden rounded-[4px]',
                                                        field.missing
                                                            ? 'bg-[repeating-linear-gradient(135deg,transparent_0_4px,hsl(var(--border)/0.38)_4px_5px)]'
                                                            : indicator
                                                              ? bedIndicators[
                                                                    indicator
                                                                ].surface
                                                              : plant
                                                                ? 'bg-muted/50 dark:bg-field/80'
                                                                : 'bg-muted/25 dark:bg-field/40',
                                                        plant &&
                                                            plant
                                                                .positionNumbers
                                                                .length > 1 &&
                                                            'ring-1 ring-inset ring-green-700/40',
                                                    )}
                                                >
                                                    {plant &&
                                                        (plant.coverUrl ? (
                                                            <PlantOrSortImage
                                                                alt=""
                                                                coverUrl={
                                                                    plant.coverUrl
                                                                }
                                                                width={44}
                                                                height={44}
                                                                className={cx(
                                                                    'size-full object-contain',
                                                                    (indicator ===
                                                                        'failed' ||
                                                                        indicator ===
                                                                            'harvested') &&
                                                                        'opacity-50',
                                                                )}
                                                            />
                                                        ) : (
                                                            <Sprout
                                                                className="size-4 text-green-800 sm:size-5 dark:text-green-200"
                                                                aria-hidden
                                                            />
                                                        ))}
                                                    {field.plants.length >
                                                        1 && (
                                                        <span className="absolute right-0 top-0 rounded-sm bg-card px-0.5 text-[9px]">
                                                            +
                                                            {field.plants
                                                                .length - 1}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </section>
        </div>
    );
}
