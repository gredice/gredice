'use client';

import { SelectItems } from '@gredice/ui/SelectItems';
import { Spinner } from '@gredice/ui/Spinner';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import type { AdminApprovalTask } from '../../../src/approvalTasks';
import { getOperationScheduleActionFailureMessage } from '../schedule/operationScheduleActionResult';
import { ApprovalTaskRow } from './ApprovalTaskRow';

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

const allRaisedBeds = 'all';

function raisedBedOptions(items: ApprovalTaskListItem[]) {
    const beds = new Map<number, string | null | undefined>();
    for (const { task } of items) {
        if (task.raisedBedId != null && !beds.has(task.raisedBedId)) {
            beds.set(task.raisedBedId, task.raisedBedPhysicalId);
        }
    }
    return Array.from(beds, ([id, physicalId]) => ({
        value: String(id),
        label: physicalId ? `Gredica ${physicalId}` : `Gredica #${id}`,
        physicalId,
    })).sort((a, b) => {
        if (a.physicalId && b.physicalId) {
            return a.physicalId.localeCompare(b.physicalId, 'hr', {
                numeric: true,
            });
        }
        if (a.physicalId || b.physicalId) return a.physicalId ? -1 : 1;
        return Number(a.value) - Number(b.value);
    });
}

export function ApprovalTaskList({ items }: { items: ApprovalTaskListItem[] }) {
    const router = useRouter();
    const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [pendingCount, setPendingCount] = useState(0);
    const pendingKeys = useRef(new Set<string>());
    const listRef = useRef<HTMLUListElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);
    const [selectedRaisedBed, setSelectedRaisedBed] = useState(allRaisedBeds);
    const bedOptions = useMemo(() => raisedBedOptions(items), [items]);
    // Filtering helps only when the queue spans more than one choice.
    const showRaisedBedFilter =
        bedOptions.length > 1 ||
        (bedOptions.length === 1 &&
            items.some(({ task }) => task.raisedBedId == null));
    // A bed drops out of the options once its requests are gone after a refresh.
    const raisedBedFilter =
        showRaisedBedFilter &&
        bedOptions.some((option) => option.value === selectedRaisedBed)
            ? selectedRaisedBed
            : allRaisedBeds;
    const visibleItems = items.filter(
        ({ task }) =>
            !hiddenKeys.has(taskKey(task)) &&
            (raisedBedFilter === allRaisedBeds ||
                String(task.raisedBedId) === raisedBedFilter),
    );

    async function resolveTask(
        item: ApprovalTaskListItem,
        action: () => Promise<unknown>,
    ) {
        const key = taskKey(item.task);
        if (pendingKeys.current.has(key)) return;
        pendingKeys.current.add(key);

        // Keep keyboard focus in the queue when its current row disappears.
        const rows = Array.from(listRef.current?.children ?? []);
        const focusedIndex = rows.findIndex((row) =>
            row.contains(document.activeElement),
        );
        if (focusedIndex >= 0) {
            const nextRow = rows[focusedIndex + 1] ?? rows[focusedIndex - 1];
            const nextButton =
                nextRow?.querySelector<HTMLElement>(
                    '[data-approval-primary-action]',
                ) ?? nextRow?.querySelector('button');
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
            {showRaisedBedFilter ? (
                <div className="border-b px-3 py-3 sm:px-4">
                    <SelectItems
                        className="w-full sm:w-60"
                        label="Gredica"
                        value={raisedBedFilter}
                        onValueChange={setSelectedRaisedBed}
                        items={[
                            { value: allRaisedBeds, label: 'Sve gredice' },
                            ...bedOptions.map(({ value, label }) => ({
                                value,
                                label,
                            })),
                        ]}
                    />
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
                        : visibleItems.length === 0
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
                ) : visibleItems.length === 0 ? (
                    raisedBedFilter === allRaisedBeds ? (
                        'Nema zahtjeva za odobrenje.'
                    ) : (
                        'Nema zahtjeva za odobrenje za odabranu gredicu.'
                    )
                ) : (
                    `Zahtjevi za odobrenje: ${visibleItems.length}`
                )}
            </div>
            {visibleItems.length > 0 ? (
                <ul
                    ref={listRef}
                    className="divide-y"
                    aria-label="Zahtjevi za odobrenje"
                >
                    {visibleItems.map((item) => {
                        const rejectAction = item.rejectAction;
                        return (
                            <ApprovalTaskRow
                                key={taskKey(item.task)}
                                task={item.task}
                                error={errors[taskKey(item.task)]}
                                onApprove={() =>
                                    resolveTask(item, item.approveAction)
                                }
                                onReject={
                                    rejectAction
                                        ? () => resolveTask(item, rejectAction)
                                        : undefined
                                }
                            />
                        );
                    })}
                </ul>
            ) : null}
        </>
    );
}
