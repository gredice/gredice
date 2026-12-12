'use client';

import { Button } from '@gredice/ui/Button';
import { Approved } from '@gredice/ui/icons';
import { AcceptRequestModal } from './AcceptRequestModal';
import type {
    BulkFieldTarget,
    BulkOperationTarget,
} from './bulkScheduleActionModel';
import { useBulkScheduleAction } from './useBulkScheduleAction';

interface BulkApproveRaisedBedButtonProps {
    physicalId: string;
    targetLabel?: string;
    fields: BulkFieldTarget[];
    operations: BulkOperationTarget[];
}

export function BulkApproveRaisedBedButton({
    physicalId,
    targetLabel,
    fields,
    operations,
}: BulkApproveRaisedBedButtonProps) {
    const runBulkScheduleAction = useBulkScheduleAction(fields, operations);

    const totalItems = fields.length + operations.length;
    const disabled = totalItems === 0;
    const targetText =
        targetLabel ??
        (physicalId === 'dan' ? 'za dan' : `za gredicu ${physicalId}`);

    return (
        <AcceptRequestModal
            title="Potvrda zadataka"
            header="Potvrda zadataka"
            label={`sve zadatke (${totalItems}) ${targetText}`}
            onConfirm={() => {
                if (totalItems > 0) {
                    return runBulkScheduleAction({ type: 'approve' });
                }
            }}
            trigger={
                <Button
                    variant="plain"
                    size="sm"
                    className="min-h-10 justify-start gap-2"
                    title="Potvrdi sve zadatke"
                    disabled={disabled}
                    aria-disabled={disabled}
                >
                    <Approved className="size-4 shrink-0" />
                    Potvrdi{' '}
                    <span className="ml-auto tabular-nums">({totalItems})</span>
                </Button>
            }
        />
    );
}

export default BulkApproveRaisedBedButton;
