import { type CroatianPluralForms, croatianPlural } from '@gredice/js/i18n';
import type { NewYearRecapStats } from '@gredice/js/newYear';

export type NewYearRecapStat = keyof NewYearRecapStats;

type FactCopy = {
    /** Stands under the number when it leads a page: "48" + this. */
    lead: CroatianPluralForms;
    /** A line of its own, such as "Korov je uklonjen **12 puta**". */
    before?: string;
    noun: CroatianPluralForms;
    after?: string;
    /** Under the number on the shared picture, and in the shared text. */
    card: CroatianPluralForms;
    /** One warm line under the leading number. It must hold for any count. */
    note: (count: number) => string;
};

/** The noun with the same ending, whatever the count. */
function withEnding(forms: CroatianPluralForms, ending: string) {
    return {
        one: `${forms.one} ${ending}`,
        few: `${forms.few} ${ending}`,
        many: `${forms.many} ${ending}`,
    };
}

const beds = { one: 'gredica', few: 'gredice', many: 'gredica' };
const kinds = {
    one: 'različita vrsta biljaka',
    few: 'različite vrste biljaka',
    many: 'različitih vrsta biljaka',
};
const waterings = {
    one: 'zalijevanje',
    few: 'zalijevanja',
    many: 'zalijevanja',
};
const times = { one: 'put', few: 'puta', many: 'puta' };
const jobs = {
    one: 'obavljena radnja',
    few: 'obavljene radnje',
    many: 'obavljenih radnji',
};
const photos = { one: 'fotografija', few: 'fotografije', many: 'fotografija' };
const questions = { one: 'pitanje', few: 'pitanja', many: 'pitanja' };
const harvests = { one: 'berba', few: 'berbe', many: 'berbi' };
const deliveries = { one: 'dostava', few: 'dostave', many: 'dostava' };
const pickups = {
    one: 'osobno preuzimanje',
    few: 'osobna preuzimanja',
    many: 'osobnih preuzimanja',
};
const days = { one: 'dan', few: 'dana', many: 'dana' };
const streakDays = withEnding(days, 'zaredom');
const sunflowers = { one: 'suncokret', few: 'suncokreta', many: 'suncokreta' };
const achievements = {
    one: 'osvojeno postignuće',
    few: 'osvojena postignuća',
    many: 'osvojenih postignuća',
};
const adventDoors = {
    one: 'otvoreno polje',
    few: 'otvorena polja',
    many: 'otvorenih polja',
};
const hearts = { one: 'srce', few: 'srca', many: 'srca' };
const edits = {
    one: 'prihvaćen prijedlog',
    few: 'prihvaćena prijedloga',
    many: 'prihvaćenih prijedloga',
};

/** Weeks and days of the recap year; 2026 is not a leap year. */
const weeksInYear = 52;
const daysInYear = 365;

export const newYearRecapFactCopy: Record<NewYearRecapStat, FactCopy> = {
    plantsSown: {
        lead: {
            one: 'biljka posađena u tvom vrtu',
            few: 'biljke posađene u tvom vrtu',
            many: 'biljaka posađeno u tvom vrtu',
        },
        noun: {
            one: 'biljka posađena',
            few: 'biljke posađene',
            many: 'biljaka posađeno',
        },
        after: 'u tvom vrtu',
        card: {
            one: 'posađena biljka',
            few: 'posađene biljke',
            many: 'posađenih biljaka',
        },
        note: (count) =>
            count === 1
                ? 'Svaki vrt počinje od jedne biljke.'
                : 'Svaka je dobila svoje mjesto u gredici.',
    },
    plantKinds: {
        lead: withEnding(kinds, 'u tvom vrtu'),
        noun: kinds,
        after: 'u jednoj godini',
        card: {
            one: 'vrsta biljaka',
            few: 'vrste biljaka',
            many: 'vrsta biljaka',
        },
        note: () => 'Lijepa raznolikost za jedan vrt.',
    },
    raisedBeds: {
        lead: withEnding(beds, 'u tvom vrtu'),
        noun: beds,
        after: 'u tvom vrtu',
        card: beds,
        note: () => 'Dobro mjesto za sve što tek dolazi.',
    },
    blocksPlaced: {
        lead: {
            one: 'blok postavljen u tvoj vrt',
            few: 'bloka postavljena u tvoj vrt',
            many: 'blokova postavljeno u tvoj vrt',
        },
        noun: {
            one: 'blok postavljen',
            few: 'bloka postavljena',
            many: 'blokova postavljeno',
        },
        after: 'u vrt',
        card: {
            one: 'postavljen blok',
            few: 'postavljena bloka',
            many: 'postavljenih blokova',
        },
        note: () => 'Vrt po tvom.',
    },
    waterings: {
        lead: withEnding(waterings, 'u tvom vrtu'),
        noun: waterings,
        after: 'u tvom vrtu',
        card: waterings,
        note: (count) =>
            count > weeksInYear + 1
                ? 'To je više zalijevanja nego što godina ima tjedana.'
                : 'Svaka je kap dobrodošla.',
    },
    careTasks: {
        lead: withEnding(jobs, 'u tvom vrtu'),
        before: 'Ukupno',
        noun: jobs,
        card: jobs,
        note: () => 'Dobar vrt raste iz malih koraka.',
    },
    weedings: {
        lead: withEnding(times, 'je uklonjen korov'),
        before: 'Korov je uklonjen',
        noun: times,
        card: {
            one: 'plijevljenje',
            few: 'plijevljenja',
            many: 'plijevljenja',
        },
        note: () => 'Više mjesta i svjetla za tvoje biljke.',
    },
    photos: {
        lead: withEnding(photos, 'iz tvog vrta'),
        noun: photos,
        after: 'iz tvog vrta',
        card: withEnding(photos, 'vrta'),
        note: () => 'Godina u slikama.',
    },
    suncokretQuestions: {
        lead: withEnding(questions, 'za Suncokreta'),
        noun: questions,
        after: 'za Suncokreta',
        card: withEnding(questions, 'za Suncokreta'),
        note: () => 'Dobro pitanje uvijek pomogne vrtu.',
    },
    harvests: {
        lead: withEnding(harvests, 'iz tvog vrta'),
        noun: harvests,
        after: 'iz tvog vrta',
        card: harvests,
        note: (count) =>
            count > 12
                ? 'To je u prosjeku više od jedne berbe mjesečno.'
                : 'Ništa nema okus kao urod iz vlastitog vrta.',
    },
    deliveries: {
        lead: withEnding(deliveries, 'do tvojih vrata'),
        noun: deliveries,
        after: 'do tvojih vrata',
        card: deliveries,
        note: () => 'Iz gredice ravno do tvog stola.',
    },
    pickups: {
        lead: withEnding(pickups, 'uroda'),
        noun: pickups,
        after: 'uroda',
        card: {
            one: 'preuzimanje',
            few: 'preuzimanja',
            many: 'preuzimanja',
        },
        note: () => 'Iz gredice ravno u tvoje ruke.',
    },
    // Only the daily reward tells which days somebody was here, and it has to
    // be collected. So these two name the reward and not the visit.
    activeDays: {
        lead: withEnding(days, 's dnevnom nagradom'),
        noun: days,
        after: 's dnevnom nagradom',
        card: withEnding(days, 's nagradom'),
        note: (count) => {
            if (count * 2 > daysInYear) return 'To je više od pola godine.';
            if (count * 3 > daysInYear) {
                return 'To je u prosjeku češće nego svaki treći dan.';
            }
            return count > weeksInYear + 1
                ? 'To je u prosjeku češće nego jednom tjedno.'
                : 'I mali se koraci zbrajaju.';
        },
    },
    longestStreak: {
        lead: withEnding(streakDays, 's dnevnom nagradom'),
        before: 'Najduži niz:',
        noun: streakDays,
        after: 's dnevnom nagradom',
        card: streakDays,
        note: () => 'Redovitost koju svaki vrt voli.',
    },
    sunflowersEarned: {
        lead: withEnding(sunflowers, 'u nagradama'),
        noun: sunflowers,
        after: 'u nagradama',
        card: sunflowers,
        note: () => 'Trud se u vrtu uvijek isplati.',
    },
    achievements: {
        lead: achievements,
        noun: achievements,
        card: {
            one: 'postignuće',
            few: 'postignuća',
            many: 'postignuća',
        },
        note: () => 'Vrt pamti svaki tvoj uspjeh.',
    },
    adventDays: {
        lead: withEnding(adventDoors, 'adventskog kalendara'),
        noun: adventDoors,
        after: 'adventskog kalendara',
        card: {
            one: 'adventsko polje',
            few: 'adventska polja',
            many: 'adventskih polja',
        },
        note: () => 'Lijep uvod u novu godinu.',
    },
    gardenLikes: {
        lead: withEnding(hearts, 'za tvoj vrt'),
        noun: hearts,
        after: 'za tvoj vrt',
        card: withEnding(hearts, 'za vrt'),
        note: () => 'Drugi vole zaviriti u tvoj vrt.',
    },
    communityEdits: {
        lead: withEnding(edits, 'za stranice Gredica'),
        noun: edits,
        after: 'za stranice Gredica',
        card: edits,
        note: () => 'Tvoje znanje sada pomaže i drugima.',
    },
};

export function formatNewYearRecapCount(count: number) {
    return count.toLocaleString('hr-HR');
}

/** How often the favourite plant was sown: "9 sadnji". */
export function formatNewYearRecapSowings(count: number) {
    return `${formatNewYearRecapCount(count)} ${newYearRecapSowings(count)}`;
}

export function newYearRecapSowings(count: number) {
    return croatianPlural(count, {
        one: 'sadnja',
        few: 'sadnje',
        many: 'sadnji',
    });
}

/** The month as in "u svibnju", from 1 to 12. */
export const newYearRecapMonths = [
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
