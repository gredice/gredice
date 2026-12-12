'use client';

import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import { Stack } from '@gredice/ui/Stack';
import { useRef, useState } from 'react';
import {
    completeFarmPlanting,
    completeFarmSelectedPlanting,
    refreshFarmScheduleAfterSubmission,
} from './actions';
import { type FarmTaskSummary, useCloseFarmTask } from './FarmTaskDetail';
import { FarmTaskResultActions } from './FarmTaskResultActions';
import { FarmTaskSummaryCard } from './FarmTaskSummaryCard';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';
import { ScheduleTaskCompletionButton } from './ScheduleTaskCompletionButton';
import {
    getScheduleTaskCompletionSuccessMessage,
    type ScheduleTaskSubmissionState,
} from './scheduleTaskSubmissionResult';
import { useSubmissionOffline } from './useSubmissionOffline';

interface CompletePlantingModalProps {
    expectedPlantCycleEventId: number;
    expectedPlantCycleVersionEventId: number;
    expectedPlantSortId: number;
    label: string;
    summary?: FarmTaskSummary;
    raisedBedId: number;
    positionIndex: number;
    defaultOpen?: boolean;
}

interface CompleteSelectedPlantingModalProps {
    expectedLifecycleVersionEventId: number;
    expectedPlantSortId: number;
    label: string;
    summary?: FarmTaskSummary;
    plantingId: number;
    defaultOpen?: boolean;
}

type CompletePlantingDialogProps = {
    complete: () => Promise<Awaited<ReturnType<typeof completeFarmPlanting>>>;
    defaultOpen: boolean;
    label: string;
    summary?: FarmTaskSummary;
    onFinished?: () => void;
};

function CompletePlantingDialog({
    complete,
    defaultOpen,
    label,
    summary,
    onFinished,
}: CompletePlantingDialogProps) {
    const [open, setOpen] = useState(defaultOpen);
    const closeTask = useCloseFarmTask();
    const offline = useSubmissionOffline(open);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string>();
    const [requiresRefresh, setRequiresRefresh] = useState(false);
    const [receiptState, setReceiptState] =
        useState<Exclude<ScheduleTaskSubmissionState, 'blocked'>>();
    const submissionInFlightRef = useRef(false);
    const errorRef = useRef<HTMLDivElement>(null);

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen && submissionInFlightRef.current) {
            return;
        }

        if (!nextOpen) {
            if (receiptState) {
                finishSuccess();
                return;
            }
            if (!requiresRefresh) {
                setErrorMessage(undefined);
            }
        }

        setOpen(nextOpen);
    };

    const handleConfirm = async () => {
        if (submissionInFlightRef.current) {
            return;
        }

        submissionInFlightRef.current = true;
        try {
            setIsSubmitting(true);
            setErrorMessage(undefined);
            setRequiresRefresh(false);
            const result = await complete();
            if (!result.success) {
                setErrorMessage(result.message);
                setRequiresRefresh(!result.canRetry);
                requestAnimationFrame(() => errorRef.current?.focus());
                return;
            }
            setReceiptState(result.state);
        } catch (error) {
            console.error('Error completing planting:', error);
            setErrorMessage(
                'Sijanje nije spremljeno. Provjeri vezu i pokušaj ponovno.',
            );
            setRequiresRefresh(false);
            requestAnimationFrame(() => errorRef.current?.focus());
        } finally {
            submissionInFlightRef.current = false;
            setIsSubmitting(false);
        }
    };

    const finishSuccess = () => {
        closeTask?.();
        setReceiptState(undefined);
        setErrorMessage(undefined);
        setRequiresRefresh(false);
        setOpen(false);
        onFinished?.();
        void refreshFarmScheduleAfterSubmission().catch((error) => {
            console.error('Error refreshing completed planting:', error);
            window.location.reload();
        });
    };

    const refreshTasks = () => {
        setErrorMessage(undefined);
        setRequiresRefresh(false);
        setOpen(false);
        window.location.reload();
    };

    return (
        <Modal
            title="Potvrda sijanja"
            className="md:rounded-2xl"
            dismissible={!isSubmitting}
            open={open}
            onOpenChange={handleOpenChange}
            trigger={
                <ScheduleTaskCompletionButton
                    actionLabel="Dovrši sijanje"
                    label={label}
                />
            }
        >
            {receiptState ? (
                <Stack spacing={4}>
                    <h2 className="farm-dialog-title">
                        {receiptState === 'completed'
                            ? 'Potvrđeno'
                            : 'Čeka potvrdu'}
                    </h2>
                    {summary && (
                        <FarmTaskSummaryCard label={label} summary={summary} />
                    )}
                    <Alert
                        color={
                            receiptState === 'completed' ? 'success' : 'info'
                        }
                        role="status"
                    >
                        {getScheduleTaskCompletionSuccessMessage({
                            kind: 'planting',
                            label,
                            state: receiptState,
                        })}
                    </Alert>
                    <FarmTaskResultActions
                        taskId={summary?.taskId}
                        onFinish={finishSuccess}
                    />
                </Stack>
            ) : (
                <Stack spacing={4}>
                    <h2 className="farm-dialog-title">Potvrdi sijanje</h2>
                    <FarmTaskSummaryCard label={label} summary={summary} />
                    {offline && (
                        <Alert color="warning" role="status">
                            Za potvrdu sijanja potrebna je internetska veza.
                        </Alert>
                    )}
                    {errorMessage ? (
                        <div
                            data-schedule-submission-error
                            ref={errorRef}
                            tabIndex={-1}
                        >
                            <Alert color="danger" role="alert">
                                {errorMessage}
                            </Alert>
                        </div>
                    ) : null}
                    <ScheduleDialogFooter buttons>
                        <Button
                            variant="outlined"
                            onClick={() => handleOpenChange(false)}
                            disabled={isSubmitting}
                            size="lg"
                        >
                            Odustani
                        </Button>
                        <Button
                            variant="solid"
                            aria-busy={isSubmitting}
                            onClick={
                                requiresRefresh ? refreshTasks : handleConfirm
                            }
                            loading={isSubmitting}
                            disabled={isSubmitting || offline}
                            size="lg"
                        >
                            {errorMessage
                                ? requiresRefresh
                                    ? 'Osvježi zadatke'
                                    : 'Pokušaj ponovno'
                                : 'Potvrdi sijanje'}
                        </Button>
                    </ScheduleDialogFooter>
                </Stack>
            )}
        </Modal>
    );
}

export function CompletePlantingModal({
    expectedPlantCycleEventId,
    expectedPlantCycleVersionEventId,
    expectedPlantSortId,
    label,
    summary,
    raisedBedId,
    positionIndex,
    defaultOpen = false,
}: CompletePlantingModalProps) {
    return (
        <CompletePlantingDialog
            complete={() =>
                completeFarmPlanting(
                    raisedBedId,
                    positionIndex,
                    expectedPlantCycleEventId,
                    expectedPlantCycleVersionEventId,
                    expectedPlantSortId,
                )
            }
            defaultOpen={defaultOpen}
            summary={summary}
            label={label}
        />
    );
}

export function CompleteSelectedPlantingModal({
    expectedLifecycleVersionEventId,
    expectedPlantSortId,
    label,
    summary,
    plantingId,
    defaultOpen = false,
}: CompleteSelectedPlantingModalProps) {
    const commandIdRef = useRef(crypto.randomUUID());

    return (
        <CompletePlantingDialog
            complete={() =>
                completeFarmSelectedPlanting(
                    plantingId,
                    expectedLifecycleVersionEventId,
                    expectedPlantSortId,
                    commandIdRef.current,
                )
            }
            defaultOpen={defaultOpen}
            summary={summary}
            label={label}
            onFinished={() => {
                commandIdRef.current = crypto.randomUUID();
            }}
        />
    );
}

export default CompletePlantingModal;
