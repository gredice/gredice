'use client';

import { Button } from '@gredice/ui/Button';
import { CalendarDays, Custom } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { type ReactNode, useContext, useState } from 'react';
import { ScheduleGroupingContext } from './FarmScheduleNavigationFrame';
import { FarmTaskSequence } from './FarmTaskSequence';
import { ScheduleDaySummaryView } from './ScheduleDaySummary';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';
import { formatTotalDuration } from './scheduleShared';
import type { ScheduleTaskAssignment } from './scheduleTaskAssignment';
import {
    getScheduleTaskSummary,
    type ScheduleTaskState,
} from './scheduleTaskState';

export interface FarmScheduleEntry {
    id: string;
    assignment: ScheduleTaskAssignment;
    locationId: string;
    location: string;
    action: string;
    priority: number;
    durationMinutes: number;
    state: ScheduleTaskState;
    label: string;
    taskLocation: string;
    row: ReactNode;
}

const owners = new Map([
    ['all', 'Cijeli tim'],
    ['mine', 'Moji zadaci'],
    ['shared', 'Bez dodjele'],
    ['other', 'Drugi članovi tima'],
]);
const statuses = new Map([
    ['all', 'Sva stanja'],
    ['actionable', 'Preostalo'],
    ['blocked', 'Blokirano'],
    ['pendingVerification', 'Čeka potvrdu'],
    ['completed', 'Potvrđeno'],
    ['failed', 'Neuspjelo'],
    ['canceled', 'Otkazano'],
]);
const initialFilters = { owner: 'all', location: 'all', status: 'all' };

export function FarmScheduleList({
    entries,
}: {
    entries: FarmScheduleEntry[];
}) {
    const grouping = useContext(ScheduleGroupingContext);
    const [filters, setFilters] = useState(initialFilters);
    const [draft, setDraft] = useState(initialFilters);
    const [open, setOpen] = useState(false);
    const locations = new Map([['all', 'Sve lokacije']]);
    for (const entry of entries)
        locations.set(entry.locationId, entry.location);
    const activeCount = Object.values(filters).filter(
        (value) => value !== 'all',
    ).length;
    const visible = entries.filter(
        (entry) =>
            (filters.owner === 'all' || entry.assignment === filters.owner) &&
            (filters.location === 'all' ||
                entry.locationId === filters.location) &&
            (filters.status === 'all' || entry.state === filters.status),
    );
    const summary = getScheduleTaskSummary(visible);
    const timeLabel =
        summary.actionable.durationMinutes > 0
            ? formatTotalDuration(summary.actionable.durationMinutes)
            : null;
    const groups = new Map<
        string,
        { title: string; priority: number; tasks: FarmScheduleEntry[] }
    >();
    for (const task of visible) {
        const key = grouping === 'bed' ? task.locationId : task.action;
        const group = groups.get(key) ?? {
            title: grouping === 'bed' ? task.location : task.action,
            priority: grouping === 'bed' ? 0 : task.priority,
            tasks: [],
        };
        group.tasks.push(task);
        groups.set(key, group);
    }
    const orderedGroups = [...groups].sort(
        ([, a], [, b]) =>
            a.priority - b.priority ||
            a.title.localeCompare(b.title, 'hr', { numeric: true }),
    );
    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <h2 className="farm-section-title">
                        {owners.get(filters.owner)}
                    </h2>
                    <div
                        className="text-xs text-muted-foreground"
                        aria-live="polite"
                    >
                        {[
                            filters.location !== 'all' &&
                                locations.get(filters.location),
                            filters.status !== 'all' &&
                                statuses.get(filters.status),
                            `Preostalo ${summary.actionable.count}`,
                            timeLabel,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                </div>
                <Modal
                    title="Filtri rasporeda"
                    className="md:rounded-2xl"
                    open={open}
                    onOpenChange={(value) => {
                        if (value) setDraft(filters);
                        setOpen(value);
                    }}
                    trigger={
                        <button type="button" className="farm-action shrink-0">
                            <Custom className="size-4" aria-hidden />
                            Filtri{activeCount > 0 ? ` (${activeCount})` : ''}
                        </button>
                    }
                >
                    <form
                        className="space-y-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            setFilters(draft);
                            setOpen(false);
                        }}
                    >
                        <h2 className="farm-dialog-title">Filtri rasporeda</h2>
                        <ScheduleDaySummaryView
                            summary={getScheduleTaskSummary(entries)}
                        />
                        {(
                            [
                                {
                                    name: 'owner',
                                    label: 'Zaduženje',
                                    options: owners,
                                },
                                {
                                    name: 'location',
                                    label: 'Lokacija',
                                    options: locations,
                                },
                                {
                                    name: 'status',
                                    label: 'Stanje',
                                    options: statuses,
                                },
                            ] as const
                        ).map(({ name, label, options }) => (
                            <label
                                key={name}
                                className="block space-y-1.5 text-sm font-semibold"
                            >
                                <span>{label}</span>
                                <select
                                    className="farm-field block font-normal"
                                    value={draft[name]}
                                    onChange={(event) =>
                                        setDraft({
                                            ...draft,
                                            [name]: event.target.value,
                                        })
                                    }
                                >
                                    {[...options].map(([value, text]) => (
                                        <option key={value} value={value}>
                                            {text}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ))}
                        <ScheduleDialogFooter buttons>
                            <Button
                                type="button"
                                variant="outlined"
                                size="lg"
                                onClick={() => setDraft(initialFilters)}
                            >
                                Očisti filtre
                            </Button>
                            <Button type="submit" size="lg">
                                Prikaži zadatke
                            </Button>
                        </ScheduleDialogFooter>
                    </form>
                </Modal>
            </div>
            {orderedGroups.length === 0 ? (
                <div className="farm-empty space-y-3 text-center">
                    <CalendarDays aria-hidden className="mx-auto size-6" />
                    <p>
                        {entries.length
                            ? 'Nema zadataka za odabrane filtre.'
                            : 'Nema zakazanih zadataka za ovaj dan.'}
                    </p>
                    {activeCount > 0 && (
                        <Button
                            variant="outlined"
                            type="button"
                            size="lg"
                            className="rounded-xl"
                            onClick={() => setFilters(initialFilters)}
                        >
                            Očisti filtre
                        </Button>
                    )}
                </div>
            ) : (
                <FarmTaskSequence
                    available={visible
                        .filter(
                            (entry) =>
                                entry.state === 'actionable' &&
                                entry.assignment !== 'other',
                        )
                        .map((entry) => ({
                            id: entry.id,
                            label: entry.label,
                            location: entry.taskLocation,
                            locationId: entry.locationId,
                        }))}
                >
                    <div className="grid items-start gap-5 xl:grid-cols-2">
                        {orderedGroups.map(([key, group]) => (
                            <section
                                key={key}
                                className="min-w-0 space-y-2 only:col-span-full"
                            >
                                <h3 className="text-[0.8125rem] font-semibold text-muted-foreground [overflow-wrap:anywhere]">
                                    {group.title} · {group.tasks.length}
                                </h3>
                                <div className="farm-list">
                                    {group.tasks
                                        .toSorted(
                                            (a, b) =>
                                                Number(
                                                    b.state === 'actionable',
                                                ) -
                                                Number(
                                                    a.state === 'actionable',
                                                ),
                                        )
                                        .map((task) => (
                                            <div
                                                key={task.id}
                                                className="first:[&>button]:rounded-t-2xl last:[&>button]:rounded-b-2xl"
                                            >
                                                {task.row}
                                            </div>
                                        ))}
                                </div>
                            </section>
                        ))}
                    </div>
                </FarmTaskSequence>
            )}
        </div>
    );
}
