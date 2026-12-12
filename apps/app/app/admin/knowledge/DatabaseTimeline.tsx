import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { CalendarDatePicker } from '@gredice/ui/CalendarDatePicker';
import { IconButton } from '@gredice/ui/IconButton';
import { ArrowLeft, ArrowRight, Calendar } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useState } from 'react';
import { type DatabaseViewProps, dateValue, property } from './databaseModel';
import { dayOffset, shiftDay } from './databaseTimelineModel';
import { useKnowledgeContext } from './knowledgeHooks';
import { useDatabaseViewDrag } from './useDatabaseViewDrag';

const dayLabel = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});
const weekday = new Intl.DateTimeFormat('hr-HR', {
    weekday: 'short',
    timeZone: 'UTC',
});
function label(day: string) {
    return dayLabel.format(new Date(day));
}

export function DatabaseTimeline(
    props: DatabaseViewProps & {
        endKey?: string;
        onMove: (row: KnowledgeItem, date: string) => Promise<boolean>;
    },
) {
    const activeId = useKnowledgeContext()?.activeRecordId;
    const {
        today,
        rows,
        base,
        column,
        endKey,
        canEdit,
        pending,
        onMove,
        onCreate,
    } = props;
    const drag = useDatabaseViewDrag(props);
    const [range, setRange] = useState(14);
    const periods = rows.map((row) => {
        const start = dateValue(property(row, column.key));
        const end = endKey ? dateValue(property(row, endKey)) : '';
        return { row, start, end: end || start };
    });
    const [anchor, setAnchor] = useState(() => {
        let nearest = '';
        for (const { start, end } of periods) {
            if (!start) continue;
            if (start <= today && end >= today) return today;
            if (
                !nearest ||
                Math.abs(dayOffset(start, today)) <
                    Math.abs(dayOffset(nearest, today))
            )
                nearest = start;
        }
        return nearest || today;
    });
    const offset = (new Date(anchor).getUTCDay() + 6) % 7;
    const first = shiftDay(anchor, -offset) ?? anchor;
    const days = Array.from({ length: range }, (_, index) =>
        shiftDay(first, index),
    ).filter((day) => day !== undefined);
    const last = days[days.length - 1];
    const change = (delta: number) =>
        setAnchor(shiftDay(first, delta) ?? first);
    async function move(row: KnowledgeItem, next: string) {
        if (canEdit && !pending && (await onMove(row, next))) setAnchor(next);
    }
    const grid = {
        gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
    };
    return (
        <section
            aria-label="Vremenska crta"
            aria-busy={pending}
            className="min-w-0 space-y-2"
        >
            <header className="flex flex-wrap items-center gap-1">
                <IconButton
                    title="Prethodno razdoblje"
                    size="sm"
                    onClick={() => change(-range)}
                >
                    <ArrowLeft className="size-4" />
                </IconButton>
                <span className="text-sm font-medium" aria-live="polite">
                    {label(first)} – {label(last)}
                </span>
                <IconButton
                    title="Sljedeće razdoblje"
                    size="sm"
                    onClick={() => change(range)}
                >
                    <ArrowRight className="size-4" />
                </IconButton>
                <Button
                    size="sm"
                    variant="plain"
                    onClick={() => setAnchor(today)}
                >
                    Danas
                </Button>
                <select
                    className="ml-auto h-8 rounded-md border bg-card px-2 text-sm"
                    aria-label="Raspon"
                    value={range}
                    onChange={(event) => setRange(Number(event.target.value))}
                >
                    <option value="7">Tjedan</option>
                    <option value="14">Dva tjedna</option>
                    <option value="28">Četiri tjedna</option>
                </select>
            </header>
            <div className="max-w-full overflow-auto rounded-lg border">
                <div
                    className="grid grid-cols-[10rem_minmax(0,1fr)] text-sm"
                    style={{ minWidth: 160 + days.length * 44 }}
                >
                    <div className="sticky left-0 z-10 flex items-center border-r bg-muted px-2 font-medium">
                        Naslov
                    </div>
                    <div className="grid divide-x bg-muted" style={grid}>
                        {days.map((day) => (
                            <button
                                type="button"
                                className={cx(
                                    'flex flex-col items-center py-1 text-xs enabled:hover:bg-accent',
                                    day === today &&
                                        'bg-sky-100 font-semibold text-sky-950',
                                )}
                                key={day}
                                disabled={!canEdit || pending}
                                title={
                                    canEdit
                                        ? `Novi zapis · ${label(day)}`
                                        : label(day)
                                }
                                onClick={() => onCreate({ [column.key]: day })}
                            >
                                <span>{weekday.format(new Date(day))}</span>
                                {Number(day.slice(-2))}
                            </button>
                        ))}
                    </div>
                    {periods.map(({ row, start, end }) => {
                        const visible =
                            start &&
                            start <= last &&
                            end >= first &&
                            end >= start;
                        const text = !start
                            ? 'Bez datuma'
                            : end < start
                              ? 'Završetak prije početka'
                              : start === end
                                ? label(start)
                                : `${label(start)} – ${label(end)}`;
                        return (
                            <div key={row.id} className="contents">
                                <div className="sticky left-0 z-10 flex min-h-11 items-center gap-1 border-r border-t bg-card px-2">
                                    <Link
                                        prefetch={false}
                                        href={`${base}/${row.id}`}
                                        aria-current={
                                            activeId === row.id
                                                ? true
                                                : undefined
                                        }
                                        className="min-w-0 flex-1 truncate hover:underline aria-[current=true]:bg-primary/10 aria-[current=true]:font-semibold"
                                        title={row.title}
                                    >
                                        {row.title}
                                    </Link>
                                    {canEdit && (
                                        <CalendarDatePicker
                                            min="1000-01-01"
                                            max="9999-12-31"
                                            value={start}
                                            disabled={pending}
                                            onValueChange={(day) =>
                                                void move(row, day)
                                            }
                                            trigger={
                                                <IconButton
                                                    size="xs"
                                                    title={`Pomakni početak · ${row.title}`}
                                                    disabled={pending}
                                                >
                                                    <Calendar className="size-4" />
                                                </IconButton>
                                            }
                                        />
                                    )}
                                </div>
                                <div
                                    {...drag.target(row.id, (source, event) => {
                                        const rect =
                                            event.currentTarget.getBoundingClientRect();
                                        const index = Math.floor(
                                            ((event.clientX - rect.left) *
                                                days.length) /
                                                rect.width,
                                        );
                                        if (days[index])
                                            void move(source, days[index]);
                                    })}
                                    className="relative grid items-center border-t py-1 data-[drop-target]:bg-sky-100/50"
                                    style={{
                                        ...grid,
                                        backgroundImage:
                                            'linear-gradient(to right, var(--color-border) 1px, transparent 1px)',
                                        backgroundSize: `${100 / days.length}% 100%`,
                                    }}
                                >
                                    {visible ? (
                                        <div
                                            {...drag.source(row)}
                                            className="mx-0.5 truncate rounded-md bg-sky-100 px-2 py-1 text-xs font-medium text-sky-950 dark:bg-sky-950 dark:text-sky-100 [&[draggable=true]]:cursor-grab"
                                            title={text}
                                            style={{
                                                gridColumn: `${Math.max(1, dayOffset(first, start) + 1)} / ${Math.min(days.length + 1, dayOffset(first, end) + 2)}`,
                                            }}
                                        >
                                            <Link
                                                prefetch={false}
                                                href={`${base}/${row.id}`}
                                                aria-current={
                                                    activeId === row.id
                                                        ? true
                                                        : undefined
                                                }
                                                draggable={false}
                                                aria-label={`${row.title} · ${text}`}
                                                className="hover:underline"
                                            >
                                                {text}
                                            </Link>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            className="col-span-full w-fit px-3 text-xs text-muted-foreground enabled:hover:underline"
                                            disabled={!start || end < start}
                                            onClick={() => setAnchor(start)}
                                        >
                                            {text}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
