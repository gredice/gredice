'use client';

import { Button } from '@gredice/ui/Button';
import { Check, Clear, Delete, Edit, FileText, Send } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useEffect, useState, useTransition } from 'react';
import { ConfirmActionButton } from '../../../../components/shared/ConfirmActionButton';
import { KnownPages } from '../../../../src/KnownPages';
import { formatBillingMoney } from '../../billing/previews/billingPreviewModel';
import {
    cancelInvoiceAction,
    changeInvoiceStatusAction,
    createReceiptAction,
    deleteInvoiceAction,
    getInvoiceReceiptAction,
} from './actions';
import {
    canCancelInvoice,
    canDeleteInvoice,
    canEditInvoice,
    type InvoiceStatus,
} from './invoiceUtils';

type Invoice = {
    id: number;
    status: string;
    invoiceNumber: string;
    totalAmount: string;
    currency: string;
};

interface InvoiceActionsProps {
    invoice: Invoice;
}

export function InvoiceActions({ invoice }: InvoiceActionsProps) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const [existingReceipt, setExistingReceipt] = useState<
        Awaited<ReturnType<typeof getInvoiceReceiptAction>>['receipt'] | null
    >(null);
    const [receiptChecked, setReceiptChecked] = useState(false);

    const status = invoice.status as InvoiceStatus;
    const canEdit = canEditInvoice(status);
    const canDelete = canDeleteInvoice(status);
    const canCancel = canCancelInvoice(status);
    const amount = formatBillingMoney(invoice.totalAmount, invoice.currency);

    // Check for existing receipt when invoice is paid
    useEffect(() => {
        if (status === 'paid' && !receiptChecked) {
            startTransition(async () => {
                const result = await getInvoiceReceiptAction(invoice.id);
                if (result.success) {
                    setExistingReceipt(result.receipt);
                }
                setReceiptChecked(true);
            });
        }
    }, [status, invoice.id, receiptChecked]);

    const handleStatusChange = (newStatus: InvoiceStatus) => {
        startTransition(async () => {
            setError(null);
            const result = await changeInvoiceStatusAction(
                invoice.id,
                newStatus,
            );
            if (!result.success) {
                setError(result.error || 'Failed to change status');
            }
        });
    };

    const handleCancel = () => {
        startTransition(async () => {
            setError(null);
            const result = await cancelInvoiceAction(invoice.id);
            if (!result.success) {
                setError(result.error || 'Failed to cancel invoice');
            }
        });
    };

    const handleDelete = () => {
        startTransition(async () => {
            setError(null);
            await deleteInvoiceAction(invoice.id);
        });
    };

    return (
        <Stack spacing={4}>
            {error && (
                <Typography
                    level="body2"
                    className="text-red-600 bg-red-50 p-2 rounded"
                >
                    {error}
                </Typography>
            )}

            <Row spacing={4} className="flex-wrap">
                {/* Edit Button */}
                {canEdit && (
                    <Button
                        variant="outlined"
                        startDecorator={<Edit className="size-4" />}
                        disabled={isPending}
                        href={`${KnownPages.Invoice(invoice.id)}/edit`}
                    >
                        Uredi
                    </Button>
                )}

                {/* Status Transition Buttons */}
                {status === 'draft' && (
                    <Button
                        variant="solid"
                        startDecorator={<FileText className="size-4" />}
                        disabled={isPending}
                        onClick={() => handleStatusChange('pending')}
                    >
                        Postavi na čekanje
                    </Button>
                )}

                {status === 'pending' && (
                    <ConfirmActionButton
                        action={() =>
                            changeInvoiceStatusAction(invoice.id, 'sent')
                        }
                        confirmLabel="Zaključaj ponudu"
                        dialogTitle="Zaključavanje ponude"
                        disabled={isPending}
                        explanation="Nakon toga je više ne možeš uređivati ni obrisati, samo označiti kao plaćenu ili otkazati. To se ne može poništiti. Kupcu se ništa ne šalje."
                        question={`Zaključati ponudu ${invoice.invoiceNumber}?`}
                        startDecorator={<Send className="size-4" />}
                        variant="solid"
                    >
                        Zaključaj
                    </ConfirmActionButton>
                )}

                {status === 'sent' && (
                    <ConfirmActionButton
                        action={() =>
                            changeInvoiceStatusAction(invoice.id, 'paid')
                        }
                        color="success"
                        confirmLabel="Označi kao plaćeno"
                        dialogTitle="Označavanje ponude kao plaćene"
                        disabled={isPending}
                        explanation={`Time potvrđuješ da je plaćeno ${amount}. Ponudu nakon toga više ne možeš otkazati, a račun stvaraš posebno. To se ne može poništiti.`}
                        question={`Označiti ponudu ${invoice.invoiceNumber} kao plaćenu?`}
                        startDecorator={<Check className="size-4" />}
                        variant="solid"
                    >
                        Označi kao plaćeno
                    </ConfirmActionButton>
                )}

                {/* Create Receipt Button - only when invoice is paid */}
                {status === 'paid' && receiptChecked && !existingReceipt && (
                    <ConfirmActionButton
                        action={() => createReceiptAction(invoice.id)}
                        color="primary"
                        confirmLabel="Stvori račun"
                        dialogTitle="Stvaranje računa"
                        disabled={isPending}
                        explanation={`Nastat će fiskalni račun na ${amount} sa sljedećim brojem. Poreznoj upravi se šalje tek kad ga fiskaliziraš. Dotad ga možeš obrisati, ali se njegov broj više neće koristiti.`}
                        question={`Stvoriti račun za ponudu ${invoice.invoiceNumber}?`}
                        startDecorator={<FileText className="size-4" />}
                        variant="solid"
                    >
                        Stvori račun
                    </ConfirmActionButton>
                )}

                {/* View Receipt Button - when receipt already exists */}
                {status === 'paid' && existingReceipt && (
                    <Button
                        variant="outlined"
                        startDecorator={<FileText className="size-4" />}
                        disabled={isPending}
                        href={KnownPages.Receipt(existingReceipt.id)}
                    >
                        Prikaži račun
                    </Button>
                )}

                {/* Cancel Button */}
                {canCancel && (
                    <ModalConfirm
                        title="Potvrdi otkazivanje"
                        header={`Otkazivanje ponude ${invoice.invoiceNumber}`}
                        onConfirm={handleCancel}
                        trigger={
                            <Button
                                variant="outlined"
                                color="warning"
                                startDecorator={<Clear className="size-4" />}
                                disabled={isPending}
                            >
                                Otkaži
                            </Button>
                        }
                    >
                        <Typography>
                            Jeste li sigurni da želite otkazati ovu ponudu? Ova
                            akcija se ne može poništiti.
                        </Typography>
                    </ModalConfirm>
                )}

                {/* Delete Button */}
                {canDelete && (
                    <ModalConfirm
                        title="Potvrdi brisanje"
                        header={`Brisanje ponude ${invoice.invoiceNumber}`}
                        onConfirm={handleDelete}
                        trigger={
                            <Button
                                variant="outlined"
                                color="danger"
                                startDecorator={<Delete className="size-4" />}
                                disabled={isPending}
                            >
                                Obriši
                            </Button>
                        }
                    >
                        <Typography>
                            Jeste li sigurni da želite obrisati ovu ponudu? Ova
                            akcija se ne može poništiti.
                        </Typography>
                    </ModalConfirm>
                )}
            </Row>
        </Stack>
    );
}
