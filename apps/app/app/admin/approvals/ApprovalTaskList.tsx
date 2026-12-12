'use client';

import { ExpandDown } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Spinner } from '@gredice/ui/Spinner';
import { Typography } from '@gredice/ui/Typography';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AdminApprovalTask } from '../../../src/approvalTasks';
import { getOperationScheduleActionFailureMessage } from '../schedule/operationScheduleActionResult';
import { ApprovalBedDetails } from './ApprovalBedDetails';
import { ApprovalTaskRow } from './ApprovalTaskRow';
import type { getApprovalBedDetails } from './getApprovalBedDetails';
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

function taskType(task: AdminApprovalTask) {
    switch (task.kind) {
        case 'plantStatusRequest':
            return 'status';
        case 'scheduleOperationVerification':
            return 'operation';
        case 'selectedPlantingVerification':
        case 'schedulePlantingVerification':
            return 'planting';
    }
}

export function ApprovalTaskList({
    items,
    loadBedDetails,
}: {
    items: ApprovalTaskListItem[];
    loadBedDetails: typeof getApprovalBedDetails;
}) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [selectedType, setSelectedType] = useState(all);
    const focusTask = useRef<string | null>(null);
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
    const remaining = items.filter(
        ({ task }) => !hiddenKeys.has(taskKey(task)),
    );
    const visibleGroups = groupByRaisedBed(
        remaining.filter(
            ({ task }) =>
                (selectedType === all || taskType(task) === selectedType) &&
                (requesterFilter === all ||
                    (task.kind === 'plantStatusRequest' &&
                        task.requestedBy === requesterFilter)),
        ),
    ).filter(
        (group) => raisedBedFilter === all || group.value === raisedBedFilter,
    );
    const visibleCount = visibleGroups.reduce(
        (count, group) => count + group.items.length,
        0,
    );

    useLayoutEffect(() => {
        if (focusTask.current === null) return;
        const row = Array.from(
            listRef.current?.querySelectorAll<HTMLElement>('[data-task-key]') ??
                [],
        ).find((element) => element.dataset.taskKey === focusTask.current);
        focusTask.current = null;
        const nextButton = row?.querySelector<HTMLButtonElement>(
            '[data-approval-primary-action]',
        );
        (nextButton ?? statusRef.current)?.focus({ preventScroll: true });
        row?.scrollIntoView({ block: 'nearest' });
    });

    async function resolveTask(
        item: ApprovalTaskListItem,
        action: () => Promise<unknown>,
        groupIndex: number,
    ) {
        const key = taskKey(item.task);
        if (pendingKeys.current.has(key)) return;
        pendingKeys.current.add(key);

        const group = visibleGroups[groupIndex];
        const itemIndex = group.items.indexOf(item);
        let nextItem = group.items[itemIndex + 1] ?? group.items[itemIndex - 1];
        if (group.items.length === 1) {
            const nextGroup =
                visibleGroups[groupIndex + 1] ?? visibleGroups[groupIndex - 1];
            if (nextGroup) {
                setExpanded((current) => ({
                    ...current,
                    [nextGroup.value]: true,
                }));
                nextItem = nextGroup.items[0];
            }
        }
        if (document.activeElement?.closest('[data-approval-row]')) {
            focusTask.current = nextItem ? nextItem.task.id : '';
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
            setExpanded((current) => ({ ...current, [group.value]: true }));
            const focusedTask =
                document.activeElement?.closest<HTMLElement>('[data-task-key]');
            if (
                document.activeElement === statusRef.current ||
                (focusedTask &&
                    focusedTask.dataset.taskKey === nextItem?.task.id)
            )
                focusTask.current = item.task.id;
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
            <div className="grid grid-cols-2 items-end gap-3 border-b px-3 py-3 sm:flex sm:flex-wrap sm:px-4">
                {showRaisedBedFilter ? (
                    <SelectItems
                        className="w-full min-w-0 sm:w-60"
                        label="Gredica"
                        value={raisedBedFilter}
                        onValueChange={(value) => {
                            setSelectedRaisedBed(value);
                            setExpanded({});
                        }}
                        items={[
                            { value: all, label: 'Sve gredice' },
                            ...bedOptions,
                        ]}
                    />
                ) : null}
                <SelectItems
                    className="w-full min-w-0 sm:w-52"
                    label="Vrsta zahtjeva"
                    value={selectedType}
                    onValueChange={(value) => {
                        setSelectedType(value);
                        setExpanded({});
                    }}
                    items={[
                        { value: all, label: 'Sve vrste' },
                        { value: 'status', label: 'Stanje biljke' },
                        { value: 'operation', label: 'Radnja' },
                        { value: 'planting', label: 'Sijanje' },
                    ]}
                />
                {requesterOptions.length > 0 ? (
                    <SelectItems
                        className="col-span-2 w-full min-w-0 sm:w-60"
                        label="Zatražio"
                        value={requesterFilter}
                        onValueChange={(value) => {
                            setSelectedRequester(value);
                            setExpanded({});
                        }}
                        items={[
                            { value: all, label: 'Svi podnositelji' },
                            ...requesterOptions,
                        ]}
                    />
                ) : null}
                <span className="col-span-2 text-sm font-medium tabular-nums sm:ml-auto sm:py-2">
                    Preostalo {visibleCount} od {remaining.length}
                </span>
            </div>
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
                    requesterFilter !== all || selectedType !== all ? (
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
                    {visibleGroups.map((group, groupIndex) => {
                        const open = expanded[group.value] ?? groupIndex === 0;
                        const { items, label, raisedBedIds, value } = group;
                        const raisedBedId = raisedBedIds.values().next().value;
                        return (
                            <div key={value}>
                                <div className="flex items-center gap-2 border-b bg-muted/60 px-3 sm:px-4">
                                    <Typography
                                        component="h2"
                                        level="body2"
                                        semiBold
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
                                    <button
                                        type="button"
                                        className="flex min-h-11 flex-1 items-center justify-end gap-2 text-sm font-medium"
                                        aria-label={`${open ? 'Sažmi' : 'Proširi'} · ${label} (${items.length})`}
                                        aria-expanded={open}
                                        onClick={() =>
                                            setExpanded((current) => ({
                                                ...current,
                                                [value]: !open,
                                            }))
                                        }
                                    >
                                        {items.length}
                                        <ExpandDown
                                            className={
                                                open
                                                    ? 'size-4 rotate-180'
                                                    : 'size-4'
                                            }
                                        />
                                    </button>
                                </div>
                                {open && (
                                    <>
                                        {Array.from(raisedBedIds, (id) => (
                                            <ApprovalBedDetails
                                                key={id}
                                                raisedBedId={id}
                                                showId={raisedBedIds.size > 1}
                                                loadBedDetails={loadBedDetails}
                                            />
                                        ))}
                                        <ul
                                            className="divide-y"
                                            aria-label={label}
                                        >
                                            {items.map((item) => {
                                                const { task, rejectAction } =
                                                    item;
                                                const key = taskKey(task);
                                                return (
                                                    <ApprovalTaskRow
                                                        key={key}
                                                        task={task}
                                                        error={errors[key]}
                                                        showRaisedBedLink={
                                                            raisedBedIds.size >
                                                            1
                                                        }
                                                        onApprove={() =>
                                                            resolveTask(
                                                                item,
                                                                item.approveAction,
                                                                groupIndex,
                                                            )
                                                        }
                                                        onReject={
                                                            rejectAction
                                                                ? () =>
                                                                      resolveTask(
                                                                          item,
                                                                          rejectAction,
                                                                          groupIndex,
                                                                      )
                                                                : undefined
                                                        }
                                                    />
                                                );
                                            })}
                                        </ul>
                                    </>
                                )}
                            </div>
                        );
                    })}
                </section>
            ) : null}
        </>
    );
}
