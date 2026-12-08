'use client';

import { SelectItems } from '@gredice/ui/SelectItems';
import { Spinner } from '@gredice/ui/Spinner';
import { Typography } from '@gredice/ui/Typography';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import type { AdminApprovalTask } from '../../../src/approvalTasks';
import { getOperationScheduleActionFailureMessage } from '../schedule/operationScheduleActionResult';
import { ApprovalTaskRow } from './ApprovalTaskRow';
import { RaisedBedTaskLink } from './RaisedBedTaskLink';

type ApprovalTaskListItem = {
    task: AdminApprovalTask;
    approveAction: () => Promise<unknown>;
    rejectAction?: () => Promise<unknown>;
};

// A newly completed version of the same task must remain reviewable.
function taskKey(task: AdminApprovalTask) {
    switch (task.kind) {
        case 'plantStatusRequest':
            return task.id;
        case 'selectedPlantingVerification':
            return `${task.id}:${task.identity.expectedLifecycleVersionEventId}`;
        case 'scheduleOperationVerification':
            return `${task.id}:${task.expectedTaskVersionEventId}`;
        case 'schedulePlantingVerification':
            return `${task.id}:${task.expectedPlantCycleEventId}:${task.expectedPlantCycleVersionEventId}`;
    }
}

const all = '';
const noRaisedBed = 'no-raised-bed';
const bedOrder = new Intl.Collator('hr', { numeric: true });

function groupByRaisedBed(items: ApprovalTaskListItem[]) {
    const groups = new Map<
        string,
        {
            value: string;
            label: string;
            order: number;
            raisedBedIds: Set<number>;
            items: ApprovalTaskListItem[];
        }
    >();
    for (const item of items) {
        const { raisedBedId, raisedBedPhysicalId } = item.task;
        const value = raisedBedPhysicalId
            ? `physical:${raisedBedPhysicalId}`
            : raisedBedId != null
              ? `bed:${raisedBedId}`
              : noRaisedBed;
        let group = groups.get(value);
        if (!group) {
            group = {
                value,
                label: raisedBedPhysicalId
                    ? `Gredica ${raisedBedPhysicalId}`
                    : raisedBedId != null
                      ? `Gredica #${raisedBedId}`
                      : 'Bez gredice',
                order: raisedBedPhysicalId ? 0 : raisedBedId != null ? 1 : 2,
                raisedBedIds: new Set(),
                items: [],
            };
            groups.set(value, group);
        }
        group.items.push(item);
        if (raisedBedId != null) group.raisedBedIds.add(raisedBedId);
    }
    return Array.from(groups.values()).sort(
        (a, b) => a.order - b.order || bedOrder.compare(a.label, b.label),
    );
}

export function ApprovalTaskList({ items }: { items: ApprovalTaskListItem[] }) {
    const router = useRouter();
    const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [pendingCount, setPendingCount] = useState(0);
    const pendingKeys = useRef(new Set<string>());
    const listRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const [selectedRaisedBed, setSelectedRaisedBed] = useState(all);
    const [selectedRequester, setSelectedRequester] = useState(all);
    const groups = useMemo(() => groupByRaisedBed(items), [items]);
    const bedOptions = groups
        .filter(({ value }) => value !== noRaisedBed)
        .map(({ value, label }) => ({ value, label }));
    const requesterOptions = useMemo(() => {
        const requesters = new Set<string>();
        for (const { task } of items) {
            if (task.kind === 'plantStatusRequest' && task.requestedBy) {
                requesters.add(task.requestedBy);
            }
        }
        return Array.from(requesters)
            .sort((a, b) => a.localeCompare(b, 'hr'))
            .map((label) => ({ value: label, label }));
    }, [items]);
    const showRaisedBedFilter = groups.length > 1 && bedOptions.length > 0;
    // Keep selections while resolving rows locally. Recheck them on refresh.
    const raisedBedFilter =
        showRaisedBedFilter &&
        bedOptions.some((option) => option.value === selectedRaisedBed)
            ? selectedRaisedBed
            : all;
    const requesterFilter = requesterOptions.some(
        ({ value }) => value === selectedRequester,
    )
        ? selectedRequester
        : all;
    const visibleGroups = groups.flatMap((group) => {
        if (raisedBedFilter !== all && group.value !== raisedBedFilter) {
            return [];
        }
        const visibleItems = group.items.filter(
            ({ task }) =>
                !hiddenKeys.has(taskKey(task)) &&
                (requesterFilter === all ||
                    (task.kind === 'plantStatusRequest' &&
                        task.requestedBy === requesterFilter)),
        );
        return visibleItems.length > 0
            ? [{ ...group, items: visibleItems }]
            : [];
    });
    const visibleCount = visibleGroups.reduce(
        (count, group) => count + group.items.length,
        0,
    );

    async function resolveTask(
        item: ApprovalTaskListItem,
        action: () => Promise<unknown>,
    ) {
        const key = taskKey(item.task);
        if (pendingKeys.current.has(key)) return;
        pendingKeys.current.add(key);

        // Keep keyboard focus in the queue when its current row disappears.
        const rows = Array.from(
            listRef.current?.querySelectorAll('[data-approval-row]') ?? [],
        );
        const focusedIndex = rows.findIndex((row) =>
            row.contains(document.activeElement),
        );
        if (focusedIndex >= 0) {
            const nextRow = rows[focusedIndex + 1] ?? rows[focusedIndex - 1];
            const nextButton = nextRow?.querySelector<HTMLButtonElement>(
                '[data-approval-primary-action]',
            );
            (nextButton ?? statusRef.current)?.focus({ preventScroll: true });
        }

        setHiddenKeys((current) => new Set(current).add(key));
        setErrors((current) => {
            const next = { ...current };
            delete next[key];
            return next;
        });
        setPendingCount((current) => current + 1);

        let failureMessage: string | undefined;
        try {
            const result = await action();
            failureMessage = getOperationScheduleActionFailureMessage(result);
            if (
                failureMessage &&
                typeof result === 'object' &&
                result !== null &&
                'conflict' in result &&
                result.conflict === true
            ) {
                router.refresh();
            }
        } catch (error) {
            unstable_rethrow(error);
            failureMessage =
                'Zahtjev nije obrađen. Pokušajte ponovno ili osvježite stranicu.';
        } finally {
            pendingKeys.current.delete(key);
            setPendingCount((current) => current - 1);
        }

        if (failureMessage) {
            const message = failureMessage;
            setHiddenKeys((current) => {
                const next = new Set(current);
                next.delete(key);
                return next;
            });
            setErrors((current) => ({ ...current, [key]: message }));
        }
    }

    return (
        <>
            {showRaisedBedFilter || requesterOptions.length > 0 ? (
                <div className="flex flex-wrap gap-3 border-b px-3 py-3 sm:px-4">
                    {showRaisedBedFilter ? (
                        <SelectItems
                            className="w-full sm:w-60"
                            label="Gredica"
                            value={raisedBedFilter}
                            onValueChange={setSelectedRaisedBed}
                            items={[
                                { value: all, label: 'Sve gredice' },
                                ...bedOptions,
                            ]}
                        />
                    ) : null}
                    {requesterOptions.length > 0 ? (
                        <SelectItems
                            className="w-full sm:w-60"
                            label="Zatražio"
                            value={requesterFilter}
                            onValueChange={setSelectedRequester}
                            items={[
                                { value: all, label: 'Svi podnositelji' },
                                ...requesterOptions,
                            ]}
                        />
                    ) : null}
                </div>
            ) : null}
            <div
                ref={statusRef}
                role="status"
                aria-live="polite"
                tabIndex={-1}
                className={
                    pendingCount > 0
                        ? 'pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border bg-background px-4 py-3 text-sm text-muted-foreground shadow-lg'
                        : visibleCount === 0
                          ? 'flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground'
                          : 'sr-only'
                }
            >
                {pendingCount > 0 ? (
                    <>
                        <Spinner
                            loadingLabel="Obrada zahtjeva"
                            aria-hidden="true"
                        />
                        Obrada zahtjeva: {pendingCount}
                    </>
                ) : visibleCount === 0 ? (
                    requesterFilter !== all ? (
                        'Nema zahtjeva za odobrenje za odabrane filtre.'
                    ) : raisedBedFilter !== all ? (
                        'Nema zahtjeva za odobrenje za odabranu gredicu.'
                    ) : (
                        'Nema zahtjeva za odobrenje.'
                    )
                ) : (
                    `Zahtjevi za odobrenje: ${visibleCount}`
                )}
            </div>
            {visibleCount > 0 ? (
                <section
                    ref={listRef}
                    className="divide-y"
                    aria-label="Zahtjevi za odobrenje"
                >
                    {visibleGroups.map((group) => {
                        const { items, label, raisedBedIds, value } = group;
                        const raisedBedId = raisedBedIds.values().next().value;
                        return (
                            <div key={value}>
                                <Typography
                                    component="h2"
                                    level="body2"
                                    semiBold
                                    className="border-b bg-muted/60 px-3 py-2 sm:px-4"
                                >
                                    {raisedBedIds.size === 1 &&
                                    raisedBedId != null ? (
                                        <RaisedBedTaskLink
                                            raisedBedId={raisedBedId}
                                            label={label}
                                        />
                                    ) : (
                                        label
                                    )}
                                </Typography>
                                <ul className="divide-y" aria-label={label}>
                                    {items.map((item) => {
                                        const { task, rejectAction } = item;
                                        const key = taskKey(task);
                                        return (
                                            <ApprovalTaskRow
                                                key={key}
                                                task={task}
                                                error={errors[key]}
                                                showRaisedBedLink={
                                                    raisedBedIds.size > 1
                                                }
                                                onApprove={() =>
                                                    resolveTask(
                                                        item,
                                                        item.approveAction,
                                                    )
                                                }
                                                onReject={
                                                    rejectAction
                                                        ? () =>
                                                              resolveTask(
                                                                  item,
                                                                  rejectAction,
                                                              )
                                                        : undefined
                                                }
                                            />
                                        );
                                    })}
                                </ul>
                            </div>
                        );
                    })}
                </section>
            ) : null}
        </>
    );
}
