/** Croatian VAT (PDV), added on top of the lines. */
const vatPercent = 25;

/** The largest value a `decimal(10,2)` column holds, in hundredths. */
const maxHundredths = 9_999_999_999;

export type InvoiceLine = {
    description: string;
    quantity: number | string;
    unitPrice: number | string;
};

/** Halves go away from zero, as they do in the database. */
function roundHalf(value: number) {
    return Math.sign(value) * Math.round(Math.abs(value));
}

/** Whole hundredths, or `null` when the value is not a number. */
function toHundredths(value: number | string) {
    if (String(value).trim() === '') return null;
    // "1.005e2" is exactly 100.5, while 1.005 * 100 is 100.49999999999999.
    const hundredths = roundHalf(Number(`${Number(value)}e2`));
    return Number.isFinite(hundredths) ? hundredths : null;
}

function toText(hundredths: number) {
    return (hundredths / 100).toFixed(2);
}

function multiply(quantity: number, unitPrice: number) {
    return roundHalf((quantity * unitPrice) / 100);
}

/**
 * Line totals, subtotal, VAT and total of an offer, ready for the database.
 * The form shows them and the server stores them, so they cannot differ.
 *
 * A value that is not a number counts as 0, because the form also asks while
 * the admin is typing. Refuse it with `findInvoiceProblem` before saving.
 */
export function calculateInvoiceAmounts<
    Line extends Pick<InvoiceLine, 'quantity' | 'unitPrice'>,
>(lines: readonly Line[], vatEnabled: boolean) {
    let subtotal = 0;
    const pricedLines = lines.map((line) => {
        const quantity = toHundredths(line.quantity) ?? 0;
        const unitPrice = toHundredths(line.unitPrice) ?? 0;
        const totalPrice = multiply(quantity, unitPrice);
        subtotal += totalPrice;
        return {
            ...line,
            quantity: toText(quantity),
            unitPrice: toText(unitPrice),
            totalPrice: toText(totalPrice),
        };
    });
    const taxAmount = vatEnabled ? roundHalf((subtotal * vatPercent) / 100) : 0;

    return {
        lines: pricedLines,
        subtotal: toText(subtotal),
        taxAmount: toText(taxAmount),
        totalAmount: toText(subtotal + taxAmount),
    };
}

function isTooLarge(hundredths: number) {
    return Math.abs(hundredths) > maxHundredths;
}

function findLineProblem(line: InvoiceLine) {
    if (!line.description.trim()) return 'upiši opis.';

    const quantity = toHundredths(line.quantity);
    if (quantity === null || quantity <= 0) return 'upiši količinu veću od 0.';

    const unitPrice = toHundredths(line.unitPrice);
    if (unitPrice === null) return 'upiši jediničnu cijenu.';

    return [quantity, unitPrice, multiply(quantity, unitPrice)].some(isTooLarge)
        ? 'iznos je prevelik.'
        : null;
}

/** What the admin has to fix before the offer can be saved, or `null`. */
export function findInvoiceProblem(
    lines: readonly InvoiceLine[],
    vatEnabled: boolean,
) {
    if (lines.length === 0) return 'Ponuda mora imati barem jednu stavku.';

    for (const [index, line] of lines.entries()) {
        const problem = findLineProblem(line);
        if (problem) return `Stavka ${index + 1}: ${problem}`;
    }

    const total = toHundredths(
        calculateInvoiceAmounts(lines, vatEnabled).totalAmount,
    );
    if (total === null || isTooLarge(total)) {
        return 'Ukupan iznos ponude je prevelik.';
    }
    return total < 0 ? 'Ukupan iznos ponude ne može biti manji od 0.' : null;
}
