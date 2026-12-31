import { croatianPlural } from '@gredice/js/i18n';
import { type NewYearRecap, newYearCelebration } from '@gredice/js/newYear';
import {
    formatNewYearRecapCount,
    formatNewYearRecapSowings,
    type NewYearRecapStat,
    newYearRecapFactCopy,
    newYearRecapMonths,
    newYearRecapSowings,
} from './newYearRecapFacts';
import { getNewYearRecapMembership } from './newYearRecapMembership';

export type NewYearRecapFactId = NewYearRecapStat | 'topPlant' | 'busiestMonth';

export type NewYearRecapFact = {
    id: NewYearRecapFactId;
    /** A sentence in three parts; the middle one stands out. */
    before: string;
    strong: string;
    after: string;
};

export type NewYearRecapLead = {
    id: NewYearRecapFactId;
    value: string;
    label: string;
    note: string;
};

export type NewYearRecapPageId = 'garden' | 'care' | 'harvest' | 'community';

export type NewYearRecapPage = {
    id: NewYearRecapPageId;
    title: string;
    lead: NewYearRecapLead;
    facts: NewYearRecapFact[];
};

export type NewYearRecapCardFact = {
    id: NewYearRecapStat;
    value: string;
    label: string;
};

export type NewYearRecapCard = {
    title: string;
    membership: string | null;
    /** At most six, most telling first. */
    facts: NewYearRecapCardFact[];
    wish: string;
};

export type NewYearRecapContent = {
    opening: {
        title: string;
        membership: string | null;
        /** For whoever joined in the recap year or after it. */
        firstYear: string | null;
        intro: string;
    };
    pages: NewYearRecapPage[];
    closing: { title: string; wish: string };
    card: NewYearRecapCard;
    share: { title: string; text: string; url: string };
};

const publicUrl = 'https://www.gredice.com';
const maxFactsOnPage = 5;
const maxFactsOnCard = 6;
const maxFactsInText = 3;

/** Shown while the recap loads, when nothing is known about the person yet. */
export const newYearRecapOpeningTitle = `Tvoja ${newYearCelebration.recapYear}. u Gredicama`;

/**
 * The order on the shared picture: first what grew and came home, then the
 * time spent, and the smaller things only when there is room.
 */
const cardOrder: NewYearRecapStat[] = [
    'plantsSown',
    'harvests',
    'waterings',
    'deliveries',
    'activeDays',
    'sunflowersEarned',
    'photos',
    'plantKinds',
    'achievements',
    'pickups',
    'longestStreak',
    'gardenLikes',
    'communityEdits',
    'weedings',
    'careTasks',
    'raisedBeds',
    'blocksPlaced',
    'adventDays',
    'suncokretQuestions',
];

/**
 * The numbers worth telling. What is missing, zero or says nothing more than
 * another number is left out here, so nothing after this has to think of it.
 */
function getTellingStats({ stats }: NewYearRecap) {
    const telling = new Map<NewYearRecapStat, number>();
    const add = (id: NewYearRecapStat, least = 1) => {
        const count = stats[id];
        if (typeof count === 'number' && Number.isFinite(count)) {
            const whole = Math.floor(count);
            if (whole >= least) telling.set(id, whole);
        }
    };
    add('plantsSown');
    add('plantKinds', 2);
    add('raisedBeds');
    add('blocksPlaced');
    add('waterings');
    add('weedings');
    add('photos');
    add('harvests');
    add('deliveries');
    add('pickups');
    add('activeDays');
    add('longestStreak', 2);
    add('sunflowersEarned');
    add('achievements');
    add('adventDays');
    add('suncokretQuestions');
    add('gardenLikes');
    add('communityEdits');
    // The total counts these three too, so it only helps when it is larger.
    add(
        'careTasks',
        (telling.get('waterings') ?? 0) +
            (telling.get('weedings') ?? 0) +
            (telling.get('harvests') ?? 0) +
            1,
    );
    return telling;
}

function createLead(id: NewYearRecapStat, count: number): NewYearRecapLead {
    const { lead, note } = newYearRecapFactCopy[id];
    return {
        id,
        value: formatNewYearRecapCount(count),
        label: croatianPlural(count, lead),
        note: note(count),
    };
}

function createFact(id: NewYearRecapStat, count: number): NewYearRecapFact {
    const { after = '', before = '', noun } = newYearRecapFactCopy[id];
    return {
        id,
        before,
        // A no-break space, so a line never ends with the bare number.
        strong: `${formatNewYearRecapCount(count)}\u00a0${croatianPlural(count, noun)}`,
        after,
    };
}

/** A title names only what the page really tells. */
function getPageTitle(
    id: NewYearRecapPageId,
    has: (...stats: NewYearRecapStat[]) => boolean,
) {
    switch (id) {
        case 'garden': {
            const garden = has('raisedBeds', 'blocksPlaced');
            if (!has('plantsSown', 'plantKinds')) {
                return garden ? 'Vrt' : 'Sadnja';
            }
            return garden ? 'Vrt i sadnja' : 'Sadnja';
        }
        case 'care':
            return 'Njega';
        case 'harvest': {
            const receiving = has('deliveries')
                ? 'dostava'
                : has('pickups')
                  ? 'preuzimanje'
                  : null;
            if (has('harvests')) {
                return receiving ? `Berba i ${receiving}` : 'Berba';
            }
            if (!has('deliveries')) return 'Preuzimanje';
            return has('pickups') ? 'Dostava i preuzimanje' : 'Dostava';
        }
        case 'community': {
            const community = has('gardenLikes', 'communityEdits');
            const game = has(
                'activeDays',
                'longestStreak',
                'sunflowersEarned',
                'achievements',
                'adventDays',
                'suncokretQuestions',
            );
            if (!community) return 'Igra';
            return game ? 'Igra i zajednica' : 'Zajednica';
        }
    }
}

function createPages(
    recap: NewYearRecap,
    telling: Map<NewYearRecapStat, number>,
) {
    const topPlantName = recap.topPlant?.name.trim();
    const topPlant =
        recap.topPlant && topPlantName && recap.topPlant.count >= 2
            ? { name: topPlantName, count: recap.topPlant.count }
            : null;
    const month =
        // One job or one plant does not make a month busy.
        (telling.get('careTasks') ?? 0) +
            (telling.get('waterings') ?? 0) +
            (telling.get('weedings') ?? 0) +
            (telling.get('harvests') ?? 0) +
            (telling.get('plantsSown') ?? 0) >
        1
            ? newYearRecapMonths[(recap.busiestMonth ?? 0) - 1]
            : undefined;
    const monthFact: NewYearRecapFact | null = month
        ? {
              id: 'busiestMonth',
              before: 'Najživlje je bilo u',
              strong: month,
              after: '',
          }
        : null;

    /** The first number leads, the next ones support it. */
    const createPage = (
        id: NewYearRecapPageId,
        order: NewYearRecapStat[],
        extra: (NewYearRecapFact | null)[] = [],
        fallbackLead: NewYearRecapLead | null = null,
    ): NewYearRecapPage | null => {
        const known = order.flatMap((stat) => {
            const count = telling.get(stat);
            return count === undefined ? [] : [{ stat, count }];
        });
        const [first, ...rest] = known;
        const lead = first ? createLead(first.stat, first.count) : fallbackLead;
        if (!lead) return null;
        const facts = rest.map(({ stat, count }) => createFact(stat, count));
        for (const fact of extra) {
            if (fact && fact.id !== lead.id) facts.push(fact);
        }
        return {
            id,
            title: getPageTitle(id, (...stats) =>
                stats.some((stat) => known.some((item) => item.stat === stat)),
            ),
            lead,
            facts: facts.slice(0, maxFactsOnPage),
        };
    };

    const careStats: NewYearRecapStat[] = [
        'waterings',
        'careTasks',
        'weedings',
        'photos',
    ];
    // Suncokret advises about the garden, so the questions belong with its
    // care; on their own they do not make a page about care.
    const hasCare = careStats.some((stat) => telling.has(stat));
    const care = hasCare
        ? createPage('care', [...careStats, 'suncokretQuestions'], [monthFact])
        : null;
    const garden = createPage(
        'garden',
        ['plantsSown', 'plantKinds', 'raisedBeds', 'blocksPlaced'],
        [
            topPlant && {
                id: 'topPlant',
                before: 'Favorit godine:',
                strong: topPlant.name,
                after: `(${formatNewYearRecapSowings(topPlant.count)})`,
            },
            care ? null : monthFact,
        ],
        topPlant && {
            id: 'topPlant',
            value: formatNewYearRecapCount(topPlant.count),
            label: `${newYearRecapSowings(topPlant.count)} biljke ${topPlant.name}`,
            note: 'Pravi favorit godine.',
        },
    );
    const harvest = createPage('harvest', [
        'harvests',
        'deliveries',
        'pickups',
    ]);
    const communityStats: NewYearRecapStat[] = [
        'activeDays',
        'longestStreak',
        'sunflowersEarned',
        'achievements',
        'gardenLikes',
        'communityEdits',
        'adventDays',
    ];
    if (!hasCare) communityStats.push('suncokretQuestions');
    const community = createPage('community', communityStats);
    return [garden, care, harvest, community].filter((page) => page !== null);
}

/** "a, b i c" */
function joinCroatian(parts: string[]) {
    if (parts.length < 2) return parts.join('');
    return `${parts.slice(0, -1).join(', ')} i ${parts.at(-1)}`;
}

/**
 * Turns what one person did into the story they see and the picture they can
 * share. Someone who did very little still gets a warm, short recap, and
 * nothing in it says what is missing.
 */
export function createNewYearRecapContent(
    recap: NewYearRecap,
    {
        now,
        publicGardenUrl = null,
    }: {
        now: Date;
        /** Only for a garden its owner has made public. */
        publicGardenUrl?: string | null;
    },
): NewYearRecapContent {
    const { newYear } = newYearCelebration;
    const telling = getTellingStats(recap);
    const pages = createPages(recap, telling);
    const membership = getNewYearRecapMembership(
        recap.memberSince,
        now,
        recap.year,
    );
    // Whoever joined after midnight has no 2026 with us to look back at.
    const joinedAfter = membership?.joined === 'after' && pages.length === 0;

    const cardFacts = cardOrder
        .flatMap((id) => {
            const count = telling.get(id);
            return count === undefined
                ? []
                : [
                      {
                          id,
                          value: formatNewYearRecapCount(count),
                          label: croatianPlural(
                              count,
                              newYearRecapFactCopy[id].card,
                          ),
                      },
                  ];
        })
        .slice(0, maxFactsOnCard);
    const cardTitle = joinedAfter
        ? 'Moj početak u Gredicama'
        : `Moja ${recap.year}. u Gredicama`;
    const cardWish = `Neka ti ${newYear}. bude još plodnija!`;
    const highlights = joinCroatian(
        cardFacts
            .slice(0, maxFactsInText)
            .map(({ label, value }) => `${value} ${label}`),
    );

    return {
        opening: {
            title: joinedAfter
                ? 'Tvoj početak u Gredicama'
                : `Tvoja ${recap.year}. u Gredicama`,
            membership: membership ? `${membership.sentence}.` : null,
            firstYear: joinedAfter
                ? 'Lijepo je započeti godinu s tobom.'
                : membership?.joined === 'during'
                  ? `${recap.year}. je tvoja prva godina s nama!`
                  : null,
            intro:
                pages.length > 0
                    ? 'Prisjeti se što se sve događalo u vrtu.'
                    : 'Pred tvojim je vrtom cijela nova sezona.',
        },
        pages,
        closing: joinedAfter
            ? {
                  title: 'Hvala ti što si s nama!',
                  wish: 'Želimo ti plodnu novu godinu!',
              }
            : {
                  // For whoever joined later it can be a single day.
                  title:
                      !membership || membership.joined === 'before'
                          ? 'Hvala ti na godini u Gredicama!'
                          : 'Hvala ti što si dio Gredica!',
                  wish: 'Lijepo je što rasteš s nama. Želimo ti još plodniju novu godinu!',
              },
        card: {
            title: cardTitle,
            membership: membership?.card ?? null,
            facts: cardFacts,
            wish: cardWish,
        },
        share: {
            title: cardTitle,
            text: `${cardTitle}${highlights ? `: ${highlights}` : ''}. ${cardWish}`,
            url: publicGardenUrl ?? publicUrl,
        },
    };
}
