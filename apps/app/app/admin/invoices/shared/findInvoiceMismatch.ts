import { calculateInvoiceAmounts } from '@gredice/js/invoices';
import { formatBillingMoney } from '../../billing/previews/billingPreviewModel';

type InvoiceAmounts = {
    currency: string;
    invoiceItems: { totalPrice: string }[];
    subtotal: string;
    totalAmount: string;
};

/**
 * Says that the lines of a stored offer add up to another amount, or `null`.
 * The old edit form stored a new amount and left the lines as they were. VAT is
 * always added to the lines, so they must give the amount without it.
 */
export function findInvoiceMismatch({
    currency,
    invoiceItems,
    subtotal,
    totalAmount,
}: InvoiceAmounts) {
    const lines = invoiceItems.map(({ totalPrice }) => ({
        quantity: 1,
        unitPrice: totalPrice,
    }));
    const linesTotal = calculateInvoiceAmounts(lines, false).subtotal;
    if (Number(linesTotal) === Number(subtotal)) {
        return null;
    }

    const vatNote =
        Number(totalAmount) === Number(subtotal) ? '' : ' bez PDV-a';
    return `Stavke ne daju spremljeni iznos. Spremljeno je ${formatBillingMoney(subtotal, currency)}${vatNote}, a stavke zajedno daju ${formatBillingMoney(linesTotal, currency)}.`;
}
