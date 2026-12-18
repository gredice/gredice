import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { buildEventCalendarMonths } from '@gredice/ui/EventCalendar';
import { IconButton } from '@gredice/ui/IconButton';
import { Add, ArrowLeft, ArrowRight } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { publishingFormatLabels } from '../../../src/social/publishingFormats';
import type { BoardActions } from '../projects/useBoardActions';
import { PublishingProviderIcon } from '../social-publishing/PublishingProviderIcon';
import { SocialPlanFormat } from './SocialPlanFormat';
import { SocialPlannerPostLink } from './SocialPlannerPostLink';
import { SocialPlanRow } from './SocialPlanRow';
import {
    calendarEntries,
    changeMonth,
    type PlannerEntry,
    planChannels,
    planFormat,
    plannerDate,
    plannerDateLabel,
    plannerStatus,
    planProviders,
} from './socialPlannerModel';

type CalendarProps = {
    items: PlannerEntry[];
    today: string;
    month: string;
    onMonth: (month: string) => void;
    onOpen: (item: KnowledgeItem) => void;
    onCreate?: (date: string) => void;
    onSchedule?: (date: string) => void;
    drag: BoardActions;
};

const week = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'];
const monthName = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    timeZone: 'UTC',
});
const months = Array.from({ length: 12 }, (_, index) => ({
    number: String(index + 1).padStart(2, '0'),
    name: monthName.format(Date.UTC(2020, index, 1)),
}));

const eventColor = {
    neutral: 'bg-muted text-foreground',
    info: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-100',
    warning:
        'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
    success:
        'bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-100',
};

export function SocialPlanCalendar({
    items,
    today,
    month,
    onMonth,
    onOpen,
    onCreate,
    onSchedule,
    drag,
}: CalendarProps) {
    const [activeDay, setActiveDay] = useState('');
    const [monthGrid, setMonthGrid] = useState(false);
    const add = onSchedule ?? onCreate;
    const addLabel = onSchedule ? 'Zakaži objavu' : 'Dodaj plan';
    const year = Number(month.slice(0, 4));
    const years = new Set([Number(today.slice(0, 4))]);
    for (let y = Math.max(1000, year - 5); y <= Math.min(9999, year + 5); y++)
        years.add(y);
    const visible: PlannerEntry[] = [];
    for (const item of items) {
        const date = plannerDate(item.fields.plannedDate);
        if (date < '1000-01-01') continue;
        years.add(Number(date.slice(0, 4)));
        if (date.startsWith(month)) visible.push(item);
    }
    const plans = calendarEntries(visible);
    const byId = new Map(plans.map((item) => [item.id, item]));
    // The shared grid builds local day keys. Parse without an offset so a
    // calendar-only editorial date never shifts when the browser is abroad.
    const [calendar] = buildEventCalendarMonths({
        visibleFrom: new Date(`${month}-01T12:00`),
        entries: plans.map((item) => ({
            id: item.id,
            date: `${item.fields.plannedDate}T12:00`,
            label: item.title,
        })),
    });
    const selectedDay = activeDay.startsWith(month)
        ? activeDay
        : today.startsWith(month)
          ? today
          : (calendar.weeks.flat().find((day) => day?.entries.length)?.key ??
            `${month}-01`);
    const selectedItems = plans.filter(
        (item) => item.fields.plannedDate === selectedDay,
    );
    const upcoming = plans
        .filter((item) => plannerDate(item.fields.plannedDate) > selectedDay)
        .sort((a, b) =>
            plannerDate(a.fields.plannedDate).localeCompare(
                plannerDate(b.fields.plannedDate),
            ),
        );
    const earlier = plans.length - selectedItems.length - upcoming.length;

    return (
        <section
            aria-label="Kalendar objava"
            className="@container/calendar space-y-3"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 @max-lg/calendar:w-full">
                    <div className="flex min-w-0 items-center gap-1">
                        <IconButton
                            title="Prethodni mjesec"
                            size="sm"
                            disabled={month === '1000-01'}
                            onClick={() => onMonth(changeMonth(month, -1))}
                        >
                            <ArrowLeft aria-hidden className="size-4" />
                        </IconButton>
                        <select
                            className="h-8 min-w-0 rounded-md border bg-field px-1 text-sm font-medium capitalize max-md:h-10"
                            aria-label="Mjesec"
                            value={month}
                            onChange={(event) => onMonth(event.target.value)}
                        >
                            {months.map(({ number, name }) => (
                                <option
                                    key={number}
                                    value={`${year}-${number}`}
                                >
                                    {name}
                                </option>
                            ))}
                        </select>
                        <select
                            className="h-8 rounded-md border bg-field px-1 text-sm font-medium max-md:h-10"
                            aria-label="Godina"
                            value={year}
                            onChange={(event) =>
                                onMonth(event.target.value + month.slice(4))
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
                            onClick={() => onMonth(changeMonth(month, 1))}
                        >
                            <ArrowRight aria-hidden className="size-4" />
                        </IconButton>
                    </div>
                    <Button
                        variant="outlined"
                        size="sm"
                        className="max-md:min-h-10"
                        onClick={() => {
                            onMonth(today.slice(0, 7));
                            setActiveDay(today);
                        }}
                    >
                        Danas
                    </Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 @max-lg/calendar:w-full">
                    <span
                        className="text-xs text-muted-foreground"
                        aria-live="polite"
                    >
                        U mjesecu {plans.length}
                    </span>
                    <Button
                        type="button"
                        className="@2xl/calendar:hidden min-h-10"
                        size="sm"
                        variant="outlined"
                        aria-expanded={monthGrid}
                        onClick={() => setMonthGrid(!monthGrid)}
                    >
                        {monthGrid
                            ? 'Dnevni red'
                            : onSchedule
                              ? 'Prikaži mjesec'
                              : 'Kalendar'}
                    </Button>
                </div>
            </div>
            <div
                className={cx(
                    'grid-cols-7 overflow-hidden rounded-lg border bg-border gap-px @2xl/calendar:grid',
                    monthGrid ? 'grid' : 'hidden',
                )}
            >
                {week.map((label) => (
                    <span
                        key={label}
                        className="bg-card py-2 text-center text-xs font-medium text-muted-foreground"
                    >
                        {label}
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
                    const label = plannerDateLabel(day.key);
                    return (
                        <div
                            key={day.key}
                            {...drag.target('plannedDate', day.key)}
                            className="min-w-0 bg-card @2xl/calendar:min-h-28 @2xl/calendar:p-1 data-[plan-over]:bg-primary/15"
                        >
                            <div className="hidden items-center justify-between @2xl/calendar:flex">
                                <span
                                    className={cx(
                                        'grid size-7 place-items-center rounded-full text-xs tabular-nums',
                                        day.key === today &&
                                            'bg-primary font-medium text-primary-foreground',
                                    )}
                                >
                                    {day.dayOfMonth}
                                </span>
                                {onCreate && !onSchedule && (
                                    <IconButton
                                        size="xs"
                                        title={`${addLabel} – ${label}`}
                                        onClick={() => onCreate(day.key)}
                                    >
                                        <Add className="size-3.5 text-muted-foreground" />
                                    </IconButton>
                                )}
                            </div>
                            <div className="hidden space-y-1 @2xl/calendar:block">
                                {day.entries.map((entry) => {
                                    const item = byId.get(entry.id);
                                    if (!item) return null;
                                    if (item.kind === 'post') {
                                        return (
                                            <SocialPlannerPostLink
                                                key={entry.id}
                                                post={item}
                                                calendar
                                            />
                                        );
                                    }
                                    const stage = plannerStatus(item);
                                    const format = planFormat(item.fields);
                                    const channels = planChannels(
                                        item.fields.channels,
                                    );
                                    const details = [
                                        channels.join(', '),
                                        item.fields.owner,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ');
                                    const description = [
                                        entry.label,
                                        publishingFormatLabels[format],
                                        stage.label,
                                        details,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ');
                                    return (
                                        <button
                                            key={entry.id}
                                            type="button"
                                            {...drag.source(item)}
                                            className={cx(
                                                'w-full rounded-md p-1.5 text-left text-xs hover:underline focus-visible:ring-2 focus-visible:ring-ring [&[draggable=true]]:cursor-grab',
                                                eventColor[stage.color],
                                            )}
                                            title={description}
                                            onClick={() => onOpen(item)}
                                        >
                                            <span className="line-clamp-2 [overflow-wrap:anywhere] font-medium">
                                                {entry.label}
                                            </span>
                                            <span className="mt-1 flex flex-wrap items-center gap-1">
                                                <SocialPlanFormat
                                                    format={format}
                                                />
                                                <span className="truncate">
                                                    {stage.label}
                                                </span>
                                                {planProviders(channels).map(
                                                    ({ name, label }) => (
                                                        <span
                                                            key={name}
                                                            title={label}
                                                            className="inline-flex"
                                                        >
                                                            <PublishingProviderIcon
                                                                provider={name}
                                                                className="size-4"
                                                            />
                                                        </span>
                                                    ),
                                                )}
                                            </span>
                                            <span className="sr-only">
                                                {details}
                                            </span>
                                        </button>
                                    );
                                })}
                                {onSchedule && day.key >= today && (
                                    <button
                                        type="button"
                                        className="flex min-h-9 w-full items-center justify-center gap-1 rounded-md border border-dashed text-xs text-muted-foreground hover:border-primary hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                                        title={`${addLabel} – ${label}`}
                                        aria-label={`${addLabel} – ${label}`}
                                        onClick={() => onSchedule(day.key)}
                                    >
                                        <Add aria-hidden className="size-4" />
                                        <span className="hidden @[48rem]/calendar:inline">
                                            Zakaži
                                        </span>
                                    </button>
                                )}
                            </div>
                            <button
                                className={cx(
                                    'flex min-h-12 w-full flex-col items-center justify-center gap-1 text-sm tabular-nums @2xl/calendar:hidden',
                                    day.key === selectedDay &&
                                        'bg-primary text-primary-foreground',
                                    day.key === today && 'font-bold underline',
                                )}
                                type="button"
                                aria-label={`${label} · planova ${day.entries.length}`}
                                aria-pressed={day.key === selectedDay}
                                onClick={() => setActiveDay(day.key)}
                            >
                                {day.dayOfMonth}
                                <span
                                    className={cx(
                                        'h-1 w-3 rounded-full',
                                        day.entries.length > 0 && 'bg-current',
                                    )}
                                />
                            </button>
                        </div>
                    );
                })}
            </div>
            <div className="space-y-2 @2xl/calendar:hidden">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium">
                        {selectedDay === today ? 'Danas · ' : ''}
                        {plannerDateLabel(selectedDay)}
                    </h2>
                    {add && (!onSchedule || selectedDay >= today) && (
                        <Button
                            size="sm"
                            variant="outlined"
                            className="min-h-10"
                            onClick={() => add(selectedDay)}
                        >
                            {addLabel}
                        </Button>
                    )}
                </div>
                {selectedItems.length === 0 ? (
                    <p className="p-3 text-center text-sm text-muted-foreground">
                        Nema planova za taj dan.
                    </p>
                ) : (
                    <ul className="divide-y">
                        {selectedItems.map((item) => (
                            <SocialPlanRow
                                key={item.id}
                                compact={false}
                                item={item}
                                onOpen={onOpen}
                            />
                        ))}
                    </ul>
                )}
                {!monthGrid && upcoming.length > 0 && (
                    <>
                        <h2 className="pt-1 text-sm font-medium">
                            Slijedi ovaj mjesec
                        </h2>
                        <ul className="divide-y">
                            {upcoming.map((item) => (
                                <SocialPlanRow
                                    key={item.id}
                                    compact={false}
                                    item={item}
                                    onOpen={onOpen}
                                />
                            ))}
                        </ul>
                    </>
                )}
                {!monthGrid && earlier > 0 && (
                    <Button
                        size="sm"
                        variant="outlined"
                        onClick={() => setActiveDay(`${month}-01`)}
                    >
                        Prikaži i ranije planove · {earlier}
                    </Button>
                )}
            </div>
        </section>
    );
}
