'use client';

import type { OperationAssignableFarmUser } from '@gredice/storage';
import { BulkApproveRaisedBedButton } from './BulkApproveRaisedBedButton';
import { BulkAssignRaisedBedButton } from './BulkAssignRaisedBedButton';
import { BulkCancelRaisedBedButton } from './BulkCancelRaisedBedButton';
import { BulkPhotoOperationImportModal } from './BulkPhotoOperationImportModal';
import { BulkRescheduleRaisedBedButton } from './BulkRescheduleRaisedBedButton';
import type { BulkPhotoOperationTarget } from './bulkPhotoOperationImportModel';
import type { BulkOperationTarget } from './bulkScheduleActionModel';
import {
    isDayBulkOperationApprovalTargetVisible,
    isDayBulkOperationAssignmentTargetVisible,
    isDayBulkOperationCancelTargetVisible,
    isDayBulkOperationRescheduleTargetVisible,
} from './scheduleOptimisticHelpers';
import { useOptimisticScheduleActions } from './useOptimisticScheduleActions';

type OperationAssignmentTarget = BulkOperationTarget & {
    farmUsers: OperationAssignableFarmUser[];
    /** Confirmed tasks must keep at least one assigned user. */
    assignmentRequired?: boolean;
};

interface ScheduleDayOperationsBulkActionsProps {
    photoOperationTargets: BulkPhotoOperationTarget[];
    operationsToApprove: BulkOperationTarget[];
    operationsToAssign: OperationAssignmentTarget[];
    operationsToReschedule: BulkOperationTarget[];
    operationsToCancel: BulkOperationTarget[];
}

export function ScheduleDayOperationsBulkActions({
    photoOperationTargets,
    operationsToApprove,
    operationsToAssign,
    operationsToReschedule,
    operationsToCancel,
}: ScheduleDayOperationsBulkActionsProps) {
    const { getOperationPatch } = useOptimisticScheduleActions();
    const visibleOperationsToApprove = operationsToApprove.filter((operation) =>
        isDayBulkOperationApprovalTargetVisible(
            getOperationPatch(operation.id),
        ),
    );
    const visibleOperationsToAssign = operationsToAssign.filter((operation) =>
        isDayBulkOperationAssignmentTargetVisible(
            getOperationPatch(operation.id),
        ),
    );
    const visibleOperationsToReschedule = operationsToReschedule.filter(
        (operation) =>
            isDayBulkOperationRescheduleTargetVisible(
                getOperationPatch(operation.id),
            ),
    );
    const visibleOperationsToCancel = operationsToCancel.filter((operation) =>
        isDayBulkOperationCancelTargetVisible(getOperationPatch(operation.id)),
    );

    return (
        <>
            <BulkPhotoOperationImportModal targets={photoOperationTargets} />
            <BulkApproveRaisedBedButton
                physicalId="dan"
                fields={[]}
                operations={visibleOperationsToApprove}
            />
            <BulkAssignRaisedBedButton
                physicalId="dan"
                fields={[]}
                operations={visibleOperationsToAssign}
            />
            <BulkRescheduleRaisedBedButton
                physicalId="dan"
                fields={[]}
                operations={visibleOperationsToReschedule}
            />
            <BulkCancelRaisedBedButton
                physicalId="dan"
                fields={[]}
                operations={visibleOperationsToCancel}
            />
        </>
    );
}
