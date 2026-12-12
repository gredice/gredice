'use client';

import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Calendar } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import type {
    BulkFieldTarget,
    BulkOperationTarget,
} from './bulkScheduleActionModel';
import { getOperationScheduleActionFailureMessage } from './operationScheduleActionResult';
import { useBulkScheduleAction } from './useBulkScheduleAction';

interface BulkRescheduleRaisedBedButtonProps {
    physicalId: string;
    targetLabel?: string;
    fields: BulkFieldTarget[];
    operations: BulkOperationTarget[];
}

function formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function BulkRescheduleRaisedBedButton({
    physicalId,
    targetLabel,
    fields,
    operations,
}: BulkRescheduleRaisedBedButtonProps) {
    const [open, setOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string>();

    const runBulkScheduleAction = useBulkScheduleAction(fields, operations);
    const totalItems = fields.length + operations.length;
    const disabled = totalItems === 0 || isSubmitting;
    const targetText =
        targetLabel ??
        (physicalId === 'dan' ? 'za dan' : `za gredicu ${physicalId}`);

    const today = new Date();
    const threeMonthsFromToday = new Date(
        today.getFullYear(),
        today.getMonth() + 3,
        today.getDate(),
    );

    const min = formatLocalDate(today);
    const max = formatLocalDate(threeMonthsFromToday);

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (totalItems === 0) {
            return;
        }

        const formData = new FormData(event.currentTarget);
        const scheduledDate = formData.get('scheduledDate');

        if (typeof scheduledDate !== 'string' || !scheduledDate) {
            return;
        }

        setErrorMessage(undefined);
        setIsSubmitting(true);
        try {
            const result = await runBulkScheduleAction({
                type: 'reschedule',
                scheduledDate,
            });
            const actionFailureMessage =
                getOperationScheduleActionFailureMessage(result);
            if (actionFailureMessage) {
                setErrorMessage(actionFailureMessage);
                return;
            }
            setOpen(false);
        } finally {
            setIsSubmitting(false);
        }
    }

    function handleOpenChange(nextOpen: boolean) {
        setOpen(nextOpen);
        if (nextOpen) {
            setErrorMessage(undefined);
        }
    }

    return (
        <Modal
            title="Skupno zakazivanje zadataka"
            open={open}
            onOpenChange={handleOpenChange}
            trigger={
                <Button
                    variant="plain"
                    size="sm"
                    className="min-h-10 justify-start gap-2"
                    title="Zakaži sve nepotvrđene zadatke"
                    disabled={disabled}
                    aria-disabled={disabled}
                    loading={isSubmitting}
                >
                    <Calendar className="size-4 shrink-0" />
                    Zakaži{' '}
                    <span className="ml-auto tabular-nums">({totalItems})</span>
                </Button>
            }
        >
            <form onSubmit={handleSubmit}>
                <Stack spacing={4}>
                    <Typography level="h5">Skupno zakazivanje</Typography>
                    <Typography>
                        Odaberite datum za sve nepotvrđene zadatke ({totalItems}
                        ) {targetText}.
                    </Typography>
                    {errorMessage ? (
                        <Typography
                            role="alert"
                            level="body2"
                            className="text-red-600"
                        >
                            {errorMessage}
                        </Typography>
                    ) : null}

                    <Input
                        type="date"
                        name="scheduledDate"
                        label="Datum"
                        className="w-full bg-card"
                        min={min}
                        max={max}
                        required
                        defaultValue={min}
                        disabled={isSubmitting}
                    />

                    <Row spacing={2} justifyContent="end">
                        <Button
                            variant="outlined"
                            onClick={() => setOpen(false)}
                            disabled={isSubmitting}
                        >
                            Odustani
                        </Button>
                        <Button
                            type="submit"
                            variant="solid"
                            loading={isSubmitting}
                            disabled={isSubmitting}
                            startDecorator={
                                <Calendar className="size-5 shrink-0" />
                            }
                        >
                            Zakaži sve
                        </Button>
                    </Row>
                </Stack>
            </form>
        </Modal>
    );
}

export default BulkRescheduleRaisedBedButton;
