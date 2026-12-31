import { timeZoneDayKey } from '@gredice/js/dates';
import type { OutletOffer } from './outletData';

// The server runs in another time zone.
const timeZone = 'Europe/Zagreb';

export const currencyFormatter = new Intl.NumberFormat('hr-HR', {
    style: 'currency',
    currency: 'EUR',
});

export const compactDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'short',
    timeZone,
});

export const longDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
});

export const longDateWithoutYearFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'long',
    timeZone,
});

export const offerEndFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
});

export function outletDiscountPercentage(offer: OutletOffer) {
    if (
        typeof offer.comparePrice !== 'number' ||
        offer.comparePrice <= offer.outletPrice
    ) {
        return null;
    }

    return Math.round(
        ((offer.comparePrice - offer.outletPrice) / offer.comparePrice) * 100,
    );
}

export function outletDiscountLabel(offer: OutletOffer) {
    const percentage = outletDiscountPercentage(offer);

    return percentage ? `Uštedi ${percentage}%` : 'Outlet cijena';
}

export function outletIsLowStock(offer: OutletOffer) {
    return offer.remainingQuantity < 4;
}

export function outletRemainingLabel(offer: OutletOffer) {
    return offer.remainingQuantity === 1
        ? 'Samo 1 preostala'
        : `Preostalo ${offer.remainingQuantity}`;
}

function zagrebYear(date: Date) {
    return timeZoneDayKey(date, timeZone).slice(0, 4);
}

export function formatOutletSowingDate(date: Date, currentDate = new Date()) {
    return zagrebYear(date) === zagrebYear(currentDate)
        ? longDateWithoutYearFormatter.format(date)
        : longDateFormatter.format(date);
}

/** The day the offer ends, as search engines read it. */
export function outletPriceValidUntil({ endAt }: Pick<OutletOffer, 'endAt'>) {
    return timeZoneDayKey(endAt, timeZone);
}
