'use client';

import type { RaisedBedFieldAssignableFarmUser } from '@gredice/storage';
import { BulkApproveRaisedBedButton } from './BulkApproveRaisedBedButton';
import { BulkAssignRaisedBedButton } from './BulkAssignRaisedBedButton';
import { BulkCancelRaisedBedButton } from './BulkCancelRaisedBedButton';
import { BulkRescheduleRaisedBedButton } from './BulkRescheduleRaisedBedButton';
import type {
    BulkCancelFieldTarget,
    BulkFieldTarget,
} from './bulkScheduleActionModel';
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
    dateKey: string;
    fieldsToApprove: BulkFieldTarget[];
    fieldsToAssign: FieldAssignmentTarget[];
    fieldsToReschedule: BulkFieldTarget[];
    fieldsToCancel: BulkCancelFieldTarget[];
}

export function ScheduleDayPlantingsBulkActions({
    dateKey,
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

    const targetLabel = `za cijeli dan · Sijanje (${dateKey})`;
    return (
        <>
            <BulkApproveRaisedBedButton
                physicalId="dan"
                targetLabel={targetLabel}
                fields={visibleFieldsToApprove}
                operations={[]}
            />
            <BulkAssignRaisedBedButton
                physicalId="dan"
                targetLabel={targetLabel}
                fields={visibleFieldsToAssign}
                operations={[]}
            />
            <BulkRescheduleRaisedBedButton
                physicalId="dan"
                targetLabel={targetLabel}
                fields={visibleFieldsToReschedule}
                operations={[]}
            />
            <BulkCancelRaisedBedButton
                physicalId="dan"
                targetLabel={targetLabel}
                fields={visibleFieldsToCancel}
                operations={[]}
            />
        </>
    );
}
