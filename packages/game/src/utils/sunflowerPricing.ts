export function getEffectiveEurPrice({
    price,
    discountPrice,
}: {
    price: number | null | undefined;
    discountPrice?: number | null;
}): number {
    if (typeof discountPrice === 'number') {
        return discountPrice;
    }

    return price ?? 0;
}

export function calculateSunflowerAmountFromPrices({
    price,
    discountPrice,
}: {
    price: number | null | undefined;
    discountPrice?: number | null;
}): number {
    const effectivePrice = getEffectiveEurPrice({ price, discountPrice });
    return Math.round(effectivePrice * 1000);
}

export function formatSunflowers(value: number) {
    return value.toLocaleString('hr-HR', {
        maximumFractionDigits: 0,
    });
}

/**
 * A sunflower amount for a tight spot, such as the balance on a phone while
 * a raised bed is open: from a million up it reads "1,2 M". It rounds down,
 * so it never shows more than there is. Show the exact amount nearby.
 */
export function formatSunflowersCompact(value: number) {
    if (!Number.isFinite(value) || value < 1_000_000) {
        return formatSunflowers(value);
    }

    const millions = Math.floor(value / 100_000) / 10;
    return `${millions.toLocaleString('hr-HR', {
        maximumFractionDigits: millions < 100 ? 1 : 0,
    })} M`;
}
