'use client';

import { Button } from '@gredice/ui/Button';
import { Close } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import { getOperationScheduleActionFailureMessage } from './operationScheduleActionResult';

interface CancelRequestModalProps {
    label: string;
    trigger: React.ReactElement;
    onSubmit: (formData: FormData) => unknown | Promise<unknown>;
    hiddenFields: React.ReactNode;
    description?: string;
    confirmLabel?: string;
    additionalFields?: React.ReactNode;
}

export function CancelRequestModal({
    label,
    trigger,
    onSubmit,
    hiddenFields,
    description,
    confirmLabel = 'Otkaži zadatak',
    additionalFields,
}: CancelRequestModalProps) {
    const [open, setOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string>();

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);

        setIsLoading(true);
        setErrorMessage(undefined);
        try {
            const result = await onSubmit(formData);
            const failureMessage =
                getOperationScheduleActionFailureMessage(result);
            if (failureMessage) {
                setErrorMessage(failureMessage);
                return;
            }
            setOpen(false);
        } catch (error) {
            console.error('Error canceling item:', error);
            alert(`Greška pri otkazivanju: ${(error as Error).message}`);
        } finally {
            setIsLoading(false);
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
            trigger={trigger}
            title={`Otkaži: ${label}`}
            open={open}
            onOpenChange={handleOpenChange}
        >
            <form onSubmit={handleSubmit}>
                <Stack spacing={4}>
                    <Typography level="h5">Otkazivanje zadatka</Typography>
                    <Typography>
                        {description ||
                            'Zadatak će biti otkazan i korisnik će biti obaviješten o otkazivanju.'}
                    </Typography>

                    {hiddenFields}

                    {additionalFields}

                    {errorMessage ? (
                        <Typography
                            role="alert"
                            level="body2"
                            className="text-red-600"
                        >
                            {errorMessage}
                        </Typography>
                    ) : null}

                    <Stack spacing={2}>
                        <Typography level="body2">
                            Razlog otkazivanja
                        </Typography>
                        <textarea
                            name="reason"
                            placeholder="Unesite razlog otkazivanja..."
                            className="w-full bg-field border border-muted rounded p-2"
                            disabled={isLoading}
                            required
                            rows={3}
                        />
                    </Stack>

                    <Row spacing={2}>
                        <Button
                            variant="plain"
                            onClick={() => setOpen(false)}
                            disabled={isLoading}
                        >
                            Odustani
                        </Button>
                        <Button
                            type="submit"
                            variant="solid"
                            color="danger"
                            disabled={isLoading}
                            loading={isLoading}
                            startDecorator={
                                <Close className="size-5 shrink-0" />
                            }
                        >
                            {confirmLabel}
                        </Button>
                    </Row>
                </Stack>
            </form>
        </Modal>
    );
}

export default CancelRequestModal;
