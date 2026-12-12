'use client';

import { Button } from '@gredice/ui/Button';
import { Checkbox } from '@gredice/ui/Checkbox';
import { Close } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type {
    BulkFieldTarget,
    BulkOperationTarget,
} from './bulkScheduleActionModel';
import { CancelRequestModal } from './CancelRequestModal';
import { useBulkScheduleAction } from './useBulkScheduleAction';

interface BulkCancelRaisedBedButtonProps {
    physicalId: string;
    targetLabel?: string;
    fields: BulkFieldTarget[];
    operations: BulkOperationTarget[];
}

export function BulkCancelRaisedBedButton({
    physicalId,
    targetLabel,
    fields,
    operations,
}: BulkCancelRaisedBedButtonProps) {
    const runBulkScheduleAction = useBulkScheduleAction(fields, operations);
    const totalItems = fields.length + operations.length;
    const disabled = totalItems === 0;
    const targetText =
        targetLabel ??
        (physicalId === 'dan' ? 'za dan' : `za gredicu ${physicalId}`);

    function handleSubmit(formData: FormData) {
        if (totalItems === 0) {
            return;
        }
        const reason = formData.get('reason');
        return runBulkScheduleAction({
            type: 'cancel',
            reason: typeof reason === 'string' ? reason : '',
            shouldRefund: formData.getAll('shouldRefund').includes('true'),
            shouldNotify: formData.getAll('shouldNotify').includes('true'),
        });
    }

    return (
        <CancelRequestModal
            label={`sve zadatke (${totalItems}) ${targetText}`}
            onSubmit={handleSubmit}
            hiddenFields={null}
            description={`Svi odabrani zadaci (${totalItems}) bit će otkazani.`}
            confirmLabel="Otkaži zadatke"
            additionalFields={
                operations.length > 0 ? (
                    <Stack spacing={2}>
                        <input
                            type="hidden"
                            name="shouldRefund"
                            value="false"
                        />
                        <Checkbox
                            className="size-5"
                            name="shouldRefund"
                            value="true"
                            defaultChecked
                            label={
                                <Typography level="body2">
                                    Vrati suncokrete za radnje
                                </Typography>
                            }
                        />
                        <input
                            type="hidden"
                            name="shouldNotify"
                            value="false"
                        />
                        <Checkbox
                            className="size-5"
                            name="shouldNotify"
                            value="true"
                            defaultChecked
                            label={
                                <Typography level="body2">
                                    Pošalji obavijest korisniku za radnje
                                </Typography>
                            }
                        />
                    </Stack>
                ) : null
            }
            trigger={
                <Button
                    variant="plain"
                    size="sm"
                    className="min-h-10 justify-start gap-2"
                    title="Otkaži sve zadatke"
                    disabled={disabled}
                    aria-disabled={disabled}
                >
                    <Close className="size-4 shrink-0" />
                    Otkaži{' '}
                    <span className="ml-auto tabular-nums">({totalItems})</span>
                </Button>
            }
        />
    );
}

export default BulkCancelRaisedBedButton;
