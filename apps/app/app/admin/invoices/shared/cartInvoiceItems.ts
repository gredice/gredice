import { calculateInvoiceAmounts } from '@gredice/js/invoices';
import { formatBillingMoney } from '../../billing/previews/billingPreviewModel';

type PricedCartItem = {
    amount: number;
    entityName: string;
    unitPrice: number | null;
};

/**
 * One offer line per cart item. An unknown price stays empty, because an empty
 * price cannot be saved, while 0 could slip through.
 */
export function cartInvoiceItems(items: PricedCartItem[]) {
    return items.map(({ amount, entityName, unitPrice }) => ({
        description: entityName,
        quantity: amount.toString(),
        unitPrice: unitPrice === null ? '' : unitPrice.toFixed(2),
        isPriceUnknown: unitPrice === null,
    }));
}

/** What an offer made from these items will add up to. */
export function cartTotalLabel(items: PricedCartItem[]) {
    const lines = cartInvoiceItems(items);
    return lines.some((line) => line.isPriceUnknown)
        ? 'Cijena nepoznata'
        : formatBillingMoney(
              calculateInvoiceAmounts(lines, false).totalAmount,
              'eur',
          );
}
