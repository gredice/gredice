'use client';

import { type ComponentProps, useEffect, useState } from 'react';
import { BulkAssignRaisedBedButton } from '../app/admin/schedule/BulkAssignRaisedBedButton';
import { ScheduleTaskGroup } from '../app/admin/schedule/ScheduleTaskGroup';

type Operations = ComponentProps<
    typeof BulkAssignRaisedBedButton
>['operations'];

const bulkAssignTargetsEvent = 'bulk-assign-harness:operations';

export function BulkAssignRaisedBedHarness({
    initialOperations,
    grouped = false,
}: {
    initialOperations: Operations;
    grouped?: boolean;
}) {
    const [operations, setOperations] = useState(initialOperations);

    useEffect(() => {
        const handleTargets = (event: Event) => {
            if (event instanceof CustomEvent) {
                setOperations(event.detail);
            }
        };
        window.addEventListener(bulkAssignTargetsEvent, handleTargets);
        return () =>
            window.removeEventListener(bulkAssignTargetsEvent, handleTargets);
    }, []);

    const assignment = (
        <BulkAssignRaisedBedButton
            physicalId="7"
            fields={[]}
            operations={operations}
        />
    );
    return (
        <div className="p-6">
            {grouped ? (
                <ScheduleTaskGroup
                    id="2026-03-18-bed-7"
                    title="Gredica 7"
                    scope="Gredica 7 · Radnje"
                    actions={assignment}
                >
                    Zalijevanje
                </ScheduleTaskGroup>
            ) : (
                assignment
            )}
        </div>
    );
}
