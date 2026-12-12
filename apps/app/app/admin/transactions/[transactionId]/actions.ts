'use server';

import { ensureInvoiceForTransaction, getTransaction } from '@gredice/storage';
import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../../../lib/auth/auth';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { financeListContext } from '../../billing/financeQuery';

export async function generateInvoiceForTransactionAction(
    transactionId: number,
    params: ReturnType<typeof financeListContext>,
) {
    await auth(['admin']);
    const context = params
        ? financeListContext({ ...params, page: String(params.page) })
        : undefined;
    function invoiceGenerationErrorUrl(message: string) {
        return listHref(KnownPages.Transaction(transactionId), {
            ...context,
            invoiceGenerationError: message,
        });
    }

    let redirectTarget: Route;
    try {
        const transaction = await getTransaction(transactionId);
        if (!transaction) {
            redirectTarget = invoiceGenerationErrorUrl(
                'Transakcija nije pronađena.',
            );
        } else {
            const result = await ensureInvoiceForTransaction({
                transactionId,
                billingSnapshot: {
                    notes: 'Ručno generirano iz admin pregleda transakcije.',
                },
                items: [
                    {
                        description: `Plaćena Gredice checkout transakcija ${transaction.stripePaymentId}`,
                        quantity: 1,
                        unitPriceCents: transaction.amount,
                        totalPriceCents: transaction.amount,
                    },
                ],
            });

            if (result.status === 'skipped') {
                console.warn('Manual invoice generation skipped', {
                    reason: result.reason,
                    transactionId,
                });
                redirectTarget = invoiceGenerationErrorUrl(result.message);
            } else {
                revalidatePath(KnownPages.Transaction(transactionId));
                revalidatePath(KnownPages.Invoices);
                revalidatePath(KnownPages.Invoice(result.invoiceId));
                redirectTarget = listHref(
                    KnownPages.Invoice(result.invoiceId),
                    context ?? {},
                );
            }
        }
    } catch (error) {
        console.error('Manual invoice generation failed', {
            error,
            transactionId,
        });
        redirectTarget = invoiceGenerationErrorUrl(
            'Generiranje ponude nije uspjelo. Provjerite podatke transakcije i pokušajte ponovno.',
        );
    }

    redirect(redirectTarget);
}
