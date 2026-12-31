// The only form customers' pages read as a number. Anything else is lost there.
const numberPattern = /^-?\d+(?:\.\d+)?$/u;

/** The typed number with a decimal point, or null when it is not a number. */
export function parseNumberText(text: string) {
    const number = text.trim().replace(',', '.');
    return numberPattern.test(number) ? number : null;
}

/** 1.2000000000000002, which the old buttons could save, counts as 1.2. */
function withoutRoundingError(number: string) {
    const rounded = Number(Number(number).toPrecision(15));
    return number.includes('.') && rounded !== Number(number)
        ? String(rounded)
        : number;
}

/** One step up or down at the last decimal the number is written with. */
export function stepNumberText(number: string, direction: 1 | -1) {
    const start = withoutRoundingError(number);
    const decimals = start.split('.')[1]?.length ?? 0;
    const step = Number(`1e-${decimals}`);

    return (Number(start) + direction * step).toFixed(decimals);
}
