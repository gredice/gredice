import type { PlantData } from '@gredice/directory-types';

export type CalendarActivity = keyof PlantData['calendar'];

export const calendarActivityKeys: CalendarActivity[] = [
    'propagating',
    'sowing',
    'planting',
    'harvest',
];

export const calendarActivities = {
    propagating: {
        filter: 'sjetva-unutra',
        name: 'Sjetva u zaštićenom prostoru',
        shortName: 'Sijanje unutra',
        color: 'bg-blue-400',
    },
    sowing: {
        filter: 'sjetva-vani',
        name: 'Izravna sjetva',
        shortName: 'Sijanje vani',
        color: 'bg-yellow-400',
    },
    planting: {
        filter: 'presadivanje',
        name: 'Presađivanje',
        shortName: 'Presađivanje',
        color: 'bg-amber-600',
    },
    harvest: {
        filter: 'berba',
        name: 'Berba',
        shortName: 'Berba',
        color: 'bg-lime-400',
    },
} as const satisfies Record<
    CalendarActivity,
    { filter: string; name: string; shortName: string; color: string }
>;

export const seasonActivities = [
    {
        filter: 'sijanje',
        name: 'Sijanje',
        keys: ['propagating', 'sowing'],
        singleActivity: undefined,
        color: calendarActivities.sowing.color,
    },
    {
        filter: 'sve',
        name: 'Sve radnje',
        keys: calendarActivityKeys,
        singleActivity: undefined,
        color: 'bg-primary',
    },
    ...calendarActivityKeys.map((key) => ({
        ...calendarActivities[key],
        singleActivity: key,
        keys: [key],
    })),
] as const;

export type PlantSeasonActivity = (typeof seasonActivities)[number]['filter'];

export function seasonActivity(value: string | null | undefined) {
    return (
        seasonActivities.find(({ filter }) => filter === value) ??
        seasonActivities[0]
    );
}

export const calendarMonthNames = [
    'Siječanj',
    'Veljača',
    'Ožujak',
    'Travanj',
    'Svibanj',
    'Lipanj',
    'Srpanj',
    'Kolovoz',
    'Rujan',
    'Listopad',
    'Studeni',
    'Prosinac',
];

export const calendarMonthShortNames = [
    'Sij',
    'Velj',
    'Ožu',
    'Tra',
    'Svi',
    'Lip',
    'Srp',
    'Kol',
    'Ruj',
    'Lis',
    'Stu',
    'Pro',
];

/** Locative forms for phrases such as "Sijanje u studenom". */
export const calendarMonthLocativeNames = [
    'siječnju',
    'veljači',
    'ožujku',
    'travnju',
    'svibnju',
    'lipnju',
    'srpnju',
    'kolovozu',
    'rujnu',
    'listopadu',
    'studenom',
    'prosincu',
];
