'use server';

import type { InvoiceLine } from '@gredice/js/invoices';
import { updateInvoiceWithItems } from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { adminRefusal } from '../../../../../lib/auth/adminRefusal';
import { parseInstant } from '../../../../../lib/utils/formValues';
import { KnownPages } from '../../../../../src/KnownPages';
import { offerErrorDetails } from '../../shared/offerErrorDetails';

interface UpdateInvoiceData {
    id: number;
    /** The version the form was opened with. */
    updatedAt: string;
    currency: string;
    status: string;
    billToName: string;
    billToEmail: string;
    billToAddress: string;
    billToCity: string;
    billToState: string;
    billToZip: string;
    billToCountry: string;
    notes: string;
    terms: string;
    issueDate: string;
    dueDate: string;
    vatEnabled: boolean;
    items: Array<InvoiceLine & { id?: number }>;
}

// The update skips `undefined`, so only `null` empties a saved value.
function optionalText(value: string) {
    return value.trim() || null;
}

export async function updateInvoiceAction(data: UpdateInvoiceData) {
    const refusal = await adminRefusal();
    if (refusal) {
        return { success: false, error: refusal };
    }

    const expectedUpdatedAt = parseInstant(data.updatedAt);
    if (!expectedUpdatedAt) {
        return {
            success: false,
            error: 'Stranica je zastarjela. Osvježi je i pokušaj ponovno.',
        };
    }
    const billToEmail = data.billToEmail.trim();
    if (!billToEmail) {
        return { success: false, error: 'Upiši email kupca.' };
    }
    const issueDate = new Date(data.issueDate);
    const dueDate = new Date(data.dueDate);
    if (Number.isNaN(issueDate.getTime()) || Number.isNaN(dueDate.getTime())) {
        return {
            success: false,
            error: 'Upiši datum izdavanja i datum dospijeća.',
        };
    }

    try {
        const result = await updateInvoiceWithItems(
            {
                id: data.id,
                currency: data.currency,
                status: data.status,
                billToName: optionalText(data.billToName),
                billToEmail,
                billToAddress: optionalText(data.billToAddress),
                billToCity: optionalText(data.billToCity),
                billToState: optionalText(data.billToState),
                billToZip: optionalText(data.billToZip),
                billToCountry: optionalText(data.billToCountry),
                notes: optionalText(data.notes),
                terms: optionalText(data.terms),
                issueDate,
                dueDate,
            },
            data.items,
            { expectedUpdatedAt, vatEnabled: data.vatEnabled },
        );
        if (result.status === 'refused') {
            return { success: false, error: result.message };
        }

        revalidatePath(KnownPages.Invoice(data.id));
        revalidatePath(KnownPages.Invoices);
        return { success: true };
    } catch (error) {
        console.error('Offer update failed', {
            invoiceId: data.id,
            error: offerErrorDetails(error),
        });
        return {
            success: false,
            error: 'Došlo je do pogreške. Pokušaj ponovno.',
        };
    }
}
