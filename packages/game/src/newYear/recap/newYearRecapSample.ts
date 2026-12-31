import type { NewYearRecap } from '@gredice/js/newYear';

/**
 * A made-up year for the local garden, the debug page and Storybook, where
 * nobody is signed in. A real garden never shows it.
 */
export const sampleNewYearRecap: NewYearRecap = {
    year: 2026,
    memberSince: '2025-09-14T08:30:00.000Z',
    topPlant: { name: 'Rajčica', count: 9 },
    busiestMonth: 5,
    stats: {
        plantsSown: 48,
        plantKinds: 12,
        raisedBeds: 3,
        harvests: 14,
        waterings: 84,
        weedings: 12,
        careTasks: 131,
        deliveries: 9,
        pickups: 2,
        photos: 46,
        sunflowersEarned: 2450,
        activeDays: 142,
        longestStreak: 17,
        blocksPlaced: 64,
        achievements: 5,
        adventDays: 21,
        suncokretQuestions: 38,
        gardenLikes: 13,
        communityEdits: 3,
    },
};
