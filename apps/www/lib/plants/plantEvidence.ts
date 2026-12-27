import { createHash } from 'node:crypto';
import { timeZoneDayKey } from '@gredice/js/dates';
import type { StaticImageData } from 'next/image';
import { normalizeRange } from '../../app/biljke/calendarRangePosition';
import { calendarActivityKeys } from './calendarActivities';
import { calendarRegion, type PlantCalendar } from './regionalCalendar';

type Attribution = {
    plantId: number;
    reviewer: string;
    role: string;
    reviewedOn: string;
};

export type CalendarReview = Attribution & {
    region: typeof calendarRegion;
    calendarDigest: string;
    reviewBefore: string;
    /** Public source and scope, including growing conditions and variety limits. */
    sourceUrl: string;
    scope: string;
};

export type PlantObservation = Attribution & {
    observedOn: string;
    location: string;
    author: string;
    text: string;
    approvedForPublication: boolean;
    photo?: {
        image: StaticImageData;
        alt: string;
        credit: string;
        approvedForPublication: boolean;
    };
};

// Only attributable, public records belong here. See docs/regional-sowing-calendar.md.
const calendarReviews: readonly CalendarReview[] = [];
const observations: readonly PlantObservation[] = [];

function realDate(day: string) {
    return (
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day
    );
}

function attributed(record: Attribution, id: number, today: string) {
    return (
        record.plantId === id &&
        record.reviewer.trim() &&
        record.role.trim() &&
        realDate(record.reviewedOn) &&
        record.reviewedOn <= today
    );
}

export function calendarDigest(calendar: PlantCalendar | undefined) {
    const windows = calendarActivityKeys.map((key) => [
        key,
        (calendar?.[key] ?? []).map((range) => normalizeRange(range)),
    ]);
    return createHash('sha256').update(JSON.stringify(windows)).digest('hex');
}

function publicSource(value: string) {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
}

export function currentCalendarReview(
    plant: { id: number; calendar?: PlantCalendar },
    today = timeZoneDayKey(new Date(), 'Europe/Zagreb'),
    reviews = calendarReviews,
) {
    const review = reviews.find(
        (record) =>
            attributed(record, plant.id, today) &&
            record.region === calendarRegion &&
            realDate(record.reviewBefore) &&
            today < record.reviewBefore &&
            record.scope.trim() &&
            publicSource(record.sourceUrl) &&
            record.calendarDigest === calendarDigest(plant.calendar),
    );
    if (!review) return undefined;
    const ranges = calendarActivityKeys.flatMap(
        (key) => plant.calendar?.[key] ?? [],
    );
    if (!ranges.length || !ranges.every(normalizeRange)) return undefined;
    const { reviewer, role, reviewedOn, sourceUrl, scope, region } = review;
    return { reviewer, role, reviewedOn, sourceUrl, scope, region };
}

export type PublishedCalendarReview = NonNullable<
    ReturnType<typeof currentCalendarReview>
>;

export function publishedObservations(
    plantId: number,
    today = timeZoneDayKey(new Date(), 'Europe/Zagreb'),
    records = observations,
) {
    return records
        .filter(
            (item) =>
                item.approvedForPublication &&
                attributed(item, plantId, today) &&
                realDate(item.observedOn) &&
                item.observedOn <= item.reviewedOn &&
                item.author.trim() &&
                item.location.trim() &&
                item.text.trim(),
        )
        .map(({ photo, ...entry }) => ({
            ...entry,
            photo:
                photo?.approvedForPublication &&
                photo.credit.trim() &&
                photo.alt.trim()
                    ? photo
                    : undefined,
        }));
}
