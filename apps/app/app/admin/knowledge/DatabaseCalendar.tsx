import { dayKeyToUtcDate } from '@gredice/js/dates';
import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { buildEventCalendarMonths } from '@gredice/ui/EventCalendar';
import { IconButton } from '@gredice/ui/IconButton';
import { Add, ArrowLeft, ArrowRight } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { DatabaseCalendarRecord } from './DatabaseCalendarRecord';
import { type DatabaseViewProps, dateValue, property } from './databaseModel';
import { useDatabaseViewDrag } from './useDatabaseViewDrag';

const week = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];
const fullDate = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'long',
    timeZone: 'UTC',
});
const monthLabel = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
});

const monthNames = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    timeZone: 'UTC',
});
const months = Array.from({ length: 12 }, (_, index) => ({
    number: String(index + 1).padStart(2, '0'),
    name: monthNames.format(new Date(Date.UTC(2020, index, 1))),
}));

function label(day: string) {
    return fullDate.format(new Date(day));
}

function nearestDay(days: Iterable<string>, today: string) {
    const anchor = Date.parse(today);
    let result = '';
    let distance = Number.POSITIVE_INFINITY;
    for (const day of days) {
        if (!day) continue;
        const gap = Math.abs(Date.parse(day) - anchor);
        if (gap < distance) {
            result = day;
            distance = gap;
        }
    }
    return result;
}

export function DatabaseCalendar(props: DatabaseViewProps) {
    const { rows, column, today, pending, base, canEdit, onCreate } = props;
    const drag = useDatabaseViewDrag(props);
    const byDay = Map.groupBy(rows, (row) => {
        const value = dateValue(property(row, column.key));
        return value >= '1000-01-01' ? value : '';
    });
    const nearest = nearestDay(byDay.keys(), today);
    const [selected, setActiveDay] = useState(nearest || today);
    const month = selected.slice(0, 7);
    const year = Number(month.slice(0, 4));
    const years = new Set([Number(today.slice(0, 4))]);
    for (
        let item = Math.max(1000, year - 5);
        item <= Math.min(9999, year + 5);
        item++
    )
        years.add(item);
    for (const day of byDay.keys()) if (day) years.add(Number(day.slice(0, 4)));
    const count = Array.from(byDay).reduce(
        (total, [day, entries]) =>
            day.startsWith(month) ? total + entries.length : total,
        0,
    );
    const undated = byDay.get('') ?? [];
    // The shared grid operates in local time. No UTC offset should shift a
    // date-only property to another day on a browser outside Zagreb.
    const [calendar] = buildEventCalendarMonths({
        visibleFrom: new Date(`${month}-01T12:00`),
        entries: [],
    });

    function goToMonth(next: string) {
        if (!dayKeyToUtcDate(`${next}-01`)) return;
        const first = Array.from(byDay.keys())
            .filter((day) => day.startsWith(next))
            .sort()[0];
        setActiveDay(first || `${next}-01`);
    }

    function step(delta: number) {
        const date = new Date(`${month}-01`);
        date.setUTCMonth(date.getUTCMonth() + delta);
        goToMonth(date.toISOString().slice(0, 7));
    }

    function record(row: KnowledgeItem, day: string) {
        return (
            <DatabaseCalendarRecord
                key={row.id}
                row={row}
                day={day}
                base={base}
                canEdit={canEdit}
                pending={pending}
                drag={drag}
                onScheduled={setActiveDay}
            />
        );
    }

    function add(day: string, compact = false) {
        return (
            canEdit && (
                <IconButton
                    size="xs"
                    className={
                        compact
                            ? '[@media(hover:hover)]:opacity-0 group-hover/day:opacity-100 group-focus-within/day:opacity-100'
                            : undefined
                    }
                    disabled={pending}
                    title={`Novi zapis · ${day ? label(day) : 'Bez datuma'}`}
                    onClick={() => onCreate({ [column.key]: day })}
                >
                    <Add aria-hidden className="size-4" />
                </IconButton>
            )
        );
    }

    return (
        <section
            aria-label={`Kalendar · ${column.name}`}
            aria-busy={pending}
            className="@container/db-calendar min-w-0 space-y-3"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1">
                    <IconButton
                        title="Prethodni mjesec"
                        size="sm"
                        disabled={month === '1000-01'}
                        onClick={() => step(-1)}
                    >
                        <ArrowLeft aria-hidden className="size-4" />
                    </IconButton>
                    <select
                        className="h-8 min-w-0 rounded-md border bg-card px-1 text-sm font-medium capitalize"
                        aria-label="Mjesec"
                        value={month}
                        onChange={(event) => goToMonth(event.target.value)}
                    >
                        {months.map(({ number, name }) => (
                            <option key={number} value={`${year}-${number}`}>
                                {name}
                            </option>
                        ))}
                    </select>
                    <select
                        className="h-8 rounded-md border bg-card px-1 text-sm font-medium"
                        aria-label="Godina"
                        value={year}
                        onChange={(event) =>
                            goToMonth(event.target.value + month.slice(4))
                        }
                    >
                        {Array.from(years)
                            .sort((a, b) => a - b)
                            .map((value) => (
                                <option key={value} value={value}>
                                    {value}.
                                </option>
                            ))}
                    </select>
                    <IconButton
                        title="Sljedeći mjesec"
                        size="sm"
                        disabled={month === '9999-12'}
                        onClick={() => step(1)}
                    >
                        <ArrowRight aria-hidden className="size-4" />
                    </IconButton>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span
                        aria-live="polite"
                        className="text-xs text-muted-foreground"
                    >
                        {count
                            ? `Zapisa u mjesecu · ${count}`
                            : 'Nema zapisa u ovom mjesecu'}
                    </span>
                    {!count && nearest && (
                        <Button
                            size="sm"
                            variant="plain"
                            onClick={() => setActiveDay(nearest)}
                        >
                            Prikaži {monthLabel.format(new Date(nearest))}
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outlined"
                        onClick={() => setActiveDay(today)}
                    >
                        Danas
                    </Button>
                </div>
            </div>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border">
                {week.map((name) => (
                    <span
                        className="bg-muted py-2 text-center text-xs font-medium text-muted-foreground"
                        key={name}
                    >
                        {name}
                    </span>
                ))}
                {calendar.weeks.flat().map((day, index) => {
                    if (!day)
                        return (
                            <div
                                key={`${month}-${index < 7 ? 'before' : 'after'}-${week[index % 7]}`}
                                className="bg-muted"
                            />
                        );
                    const entries = byDay.get(day.key) ?? [];
                    const current = day.key === today;
                    return (
                        <div
                            key={day.key}
                            {...drag.target(day.key)}
                            className="group/day min-w-0 bg-card data-[drop-target]:bg-sky-100 @3xl/db-calendar:min-h-28 @3xl/db-calendar:p-1 dark:data-[drop-target]:bg-sky-900"
                        >
                            <div className="hidden items-center justify-between @3xl/db-calendar:flex">
                                <time
                                    dateTime={day.key}
                                    aria-current={current ? 'date' : undefined}
                                    className={cx(
                                        'grid size-7 place-items-center rounded-full text-xs tabular-nums',
                                        current &&
                                            'bg-primary font-medium text-primary-foreground',
                                    )}
                                >
                                    {day.dayOfMonth}
                                </time>
                                {add(day.key, true)}
                            </div>
                            <ul className="mt-1 hidden space-y-1 @3xl/db-calendar:block">
                                {entries.map((row) => record(row, day.key))}
                            </ul>
                            <button
                                type="button"
                                aria-label={`${label(day.key)} · zapisa ${entries.length}`}
                                aria-current={current ? 'date' : undefined}
                                aria-pressed={day.key === selected}
                                className={cx(
                                    'flex min-h-12 w-full flex-col items-center justify-center gap-1 text-sm tabular-nums aria-pressed:bg-primary aria-pressed:text-primary-foreground @3xl/db-calendar:hidden',
                                    current && 'font-bold underline',
                                )}
                                onClick={() => setActiveDay(day.key)}
                            >
                                {day.dayOfMonth}
                                <span
                                    className={cx(
                                        'h-1 w-3 rounded-full',
                                        entries.length > 0 && 'bg-current',
                                    )}
                                />
                            </button>
                        </div>
                    );
                })}
            </div>
            <section
                aria-label={label(selected)}
                className="space-y-2 @3xl/db-calendar:hidden"
            >
                <header className="flex items-center justify-between">
                    <h3 className="text-sm font-medium">{label(selected)}</h3>
                    {add(selected)}
                </header>
                {byDay.has(selected) ? (
                    <ul className="space-y-1">
                        {byDay
                            .get(selected)
                            ?.map((row) => record(row, selected))}
                    </ul>
                ) : (
                    <p className="text-xs text-muted-foreground">
                        Nema zapisa za ovaj dan
                    </p>
                )}
            </section>
            <section
                {...drag.target('')}
                aria-label="Bez datuma"
                className="space-y-1 rounded-lg border border-dashed p-2 data-[drop-target]:border-sky-500 data-[drop-target]:bg-sky-100 dark:data-[drop-target]:bg-sky-900"
            >
                <header className="flex items-center gap-2">
                    <h3 className="text-sm font-medium">Bez datuma</h3>
                    <span className="mr-auto text-xs text-muted-foreground">
                        {undated.length}
                    </span>
                    {add('')}
                </header>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-1.5">
                    {undated.map((row) => record(row, ''))}
                </ul>
            </section>
        </section>
    );
}
