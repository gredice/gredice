'use client';

import type { RaisedBedFieldAssignableFarmUser } from '@gredice/storage';
import { BulkApproveRaisedBedButton } from './BulkApproveRaisedBedButton';
import { BulkAssignRaisedBedButton } from './BulkAssignRaisedBedButton';
import { BulkCancelRaisedBedButton } from './BulkCancelRaisedBedButton';
import { BulkRescheduleRaisedBedButton } from './BulkRescheduleRaisedBedButton';
import type { BulkFieldTarget } from './bulkScheduleActionModel';
import {
    isDayBulkFieldApprovalTargetVisible,
    isDayBulkFieldAssignmentTargetVisible,
    isDayBulkFieldCancelTargetVisible,
    isDayBulkFieldRescheduleTargetVisible,
} from './scheduleOptimisticHelpers';
import { useOptimisticScheduleActions } from './useOptimisticScheduleActions';

type FieldAssignmentTarget = BulkFieldTarget & {
    farmUsers: RaisedBedFieldAssignableFarmUser[];
    /** Confirmed tasks must keep at least one assigned user. */
    assignmentRequired?: boolean;
};

interface ScheduleDayPlantingsBulkActionsProps {
    fieldsToApprove: BulkFieldTarget[];
    fieldsToAssign: FieldAssignmentTarget[];
    fieldsToReschedule: BulkFieldTarget[];
    fieldsToCancel: BulkFieldTarget[];
}

export function ScheduleDayPlantingsBulkActions({
    fieldsToApprove,
    fieldsToAssign,
    fieldsToReschedule,
    fieldsToCancel,
}: ScheduleDayPlantingsBulkActionsProps) {
    const { getFieldPatch } = useOptimisticScheduleActions();
    const visibleFieldsToApprove = fieldsToApprove.filter((field) =>
        isDayBulkFieldApprovalTargetVisible(getFieldPatch(field.id)),
    );
    const visibleFieldsToAssign = fieldsToAssign.filter((field) =>
        isDayBulkFieldAssignmentTargetVisible(getFieldPatch(field.id)),
    );
    const visibleFieldsToReschedule = fieldsToReschedule.filter((field) =>
        isDayBulkFieldRescheduleTargetVisible(getFieldPatch(field.id)),
    );
    const visibleFieldsToCancel = fieldsToCancel.filter((field) =>
        isDayBulkFieldCancelTargetVisible(getFieldPatch(field.id)),
    );

    return (
        <>
            <BulkApproveRaisedBedButton
                physicalId="dan"
                fields={visibleFieldsToApprove}
                operations={[]}
            />
            <BulkAssignRaisedBedButton
                physicalId="dan"
                fields={visibleFieldsToAssign}
                operations={[]}
            />
            <BulkRescheduleRaisedBedButton
                physicalId="dan"
                fields={visibleFieldsToReschedule}
                operations={[]}
            />
            <BulkCancelRaisedBedButton
                physicalId="dan"
                fields={visibleFieldsToCancel}
                operations={[]}
            />
        </>
    );
}
