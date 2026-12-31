/**
 * The New Year fireworks and the recap of the year that ends with them.
 *
 * Opens at 20:00 in Zagreb on New Year's Eve and stays open for three nights,
 * until 20:00 on 3 January. Both ends are in winter time (UTC+1).
 */
export const newYearCelebration = {
    id: 'new-year-2027',
    recapYear: 2026,
    newYear: 2027,
    startsAt: '2026-12-31T19:00:00.000Z',
    endsAt: '2027-01-03T19:00:00.000Z',
    timeZone: 'Europe/Zagreb',
} as const;

const startsAtMs = Date.parse(newYearCelebration.startsAt);
const endsAtMs = Date.parse(newYearCelebration.endsAt);

export type NewYearCelebrationPhase = 'upcoming' | 'open' | 'closed';

export function getNewYearCelebrationPhase(
    now: Date | number,
): NewYearCelebrationPhase {
    const time = typeof now === 'number' ? now : now.getTime();
    if (time < startsAtMs) return 'upcoming';
    return time < endsAtMs ? 'open' : 'closed';
}

/** Milliseconds until the celebration next opens or closes, or `null`. */
export function getNewYearCelebrationChangeDelay(now: Date | number) {
    const time = typeof now === 'number' ? now : now.getTime();
    if (time < startsAtMs) return startsAtMs - time;
    return time < endsAtMs ? endsAtMs - time : null;
}

/** `GET /api/occasions/new-year` */
export type NewYearCelebrationStatus = {
    /** ISO time on the server, which decides whether the celebration is open. */
    serverTime: string;
    open: boolean;
    /** ISO time when this person started their one show, or `null`. */
    startedAt: string | null;
};

/**
 * What one person did in Gredice in the recap year.
 *
 * `null` means the number could not be read, 0 means it did not happen. The
 * recap shows neither, so nobody is told what they did not do.
 */
export type NewYearRecapStats = {
    /** Plants that reached the soil, not only planned ones. */
    plantsSown: number | null;
    /** Different kinds of plants among them, such as tomato or lettuce. */
    plantKinds: number | null;
    raisedBeds: number | null;
    harvests: number | null;
    waterings: number | null;
    weedings: number | null;
    /** Every finished job in the garden, the ones above included. */
    careTasks: number | null;
    /** Delivery visits to the door. One visit can bring several harvests. */
    deliveries: number | null;
    pickups: number | null;
    /** Photos of the garden that came back with finished jobs. */
    photos: number | null;
    /** Sunflowers received as rewards, without purchases and refunds. */
    sunflowersEarned: number | null;
    /** Different days on which the daily reward was collected. */
    activeDays: number | null;
    /** Most days in a row. */
    longestStreak: number | null;
    /** Blocks and decorations placed in the garden. */
    blocksPlaced: number | null;
    achievements: number | null;
    /** Doors opened in the 2026 Advent calendar. */
    adventDays: number | null;
    /** Questions this person asked Suncokret. */
    suncokretQuestions: number | null;
    /** Hearts other people gave the garden. */
    gardenLikes: number | null;
    /** Suggestions for the plant guides that were accepted. */
    communityEdits: number | null;
};

export type NewYearRecap = {
    year: number;
    /** ISO time when this person joined Gredice. */
    memberSince: string;
    /** The plant sown most often, with how many times. */
    topPlant: { name: string; count: number } | null;
    /** Month (1 to 12) with the most finished jobs and sowings. */
    busiestMonth: number | null;
    stats: NewYearRecapStats;
};
