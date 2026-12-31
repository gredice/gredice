import assert from 'node:assert/strict';
import test from 'node:test';
import type { NewYearRecap, NewYearRecapStats } from '@gredice/js/newYear';
import {
    createNewYearRecapContent,
    type NewYearRecapContent,
} from './newYearRecapContent';
import { newYearRecapFactCopy } from './newYearRecapFacts';
import { sampleNewYearRecap } from './newYearRecapSample';

const now = new Date('2026-12-31T20:30:00+01:00');

const noStats: NewYearRecapStats = {
    plantsSown: null,
    plantKinds: null,
    raisedBeds: null,
    harvests: null,
    waterings: null,
    weedings: null,
    careTasks: null,
    deliveries: null,
    pickups: null,
    photos: null,
    sunflowersEarned: null,
    activeDays: null,
    longestStreak: null,
    blocksPlaced: null,
    achievements: null,
    adventDays: null,
    suncokretQuestions: null,
    gardenLikes: null,
    communityEdits: null,
};

type StatId = keyof NewYearRecapStats;
const statIds = Object.keys(noStats).filter(
    (id): id is StatId => id in noStats,
);

function build(
    stats: Partial<NewYearRecapStats> = {},
    recap: Partial<NewYearRecap> = {},
) {
    return createNewYearRecapContent(
        {
            year: 2026,
            memberSince: '2025-09-14T08:30:00.000Z',
            topPlant: null,
            busiestMonth: null,
            ...recap,
            stats: { ...noStats, ...stats },
        },
        { now },
    );
}

/** Everything a person can read on the pages and the shared picture. */
function readTexts(content: NewYearRecapContent) {
    const { card, closing, opening, pages, share } = content;
    return [
        ...Object.values(opening),
        ...pages.flatMap(({ facts, lead, title }) => [
            title,
            `${lead.value} ${lead.label}`,
            lead.note,
            ...facts.map(({ after, before, strong }) =>
                `${before} ${strong} ${after}`.trim(),
            ),
        ]),
        closing.title,
        closing.wish,
        card.title,
        card.membership,
        ...card.facts.map(({ label, value }) => `${value} ${label}`),
        card.wish,
        share.title,
        share.text,
    ].flatMap((text) => (text ? [text.replaceAll('\u00a0', ' ')] : []));
}

/** Wording that would tell someone what they did not do. */
const revealing =
    /(?:^|[^\d.,])0(?![\d.,]*\d)|\b(?:nula|nijed\w*|nema\w*|nisi|nije|još ne|undefined|null|NaN)\b/iu;

function assertNothingRevealed(content: NewYearRecapContent, note: string) {
    for (const text of readTexts(content)) {
        assert.doesNotMatch(
            text.replace('Ništa nema okus', ''),
            revealing,
            `${note}: ${text}`,
        );
        assert.doesNotMatch(text, / {2}|\(\)| [.,!]/u, `${note}: ${text}`);
    }
}

function titles(content: NewYearRecapContent) {
    return content.pages.map(({ title }) => title);
}

test('a full year fills four pages in order', () => {
    const content = createNewYearRecapContent(sampleNewYearRecap, { now });

    assert.deepEqual(titles(content), [
        'Vrt i sadnja',
        'Njega',
        'Berba i dostava',
        'Igra i zajednica',
    ]);
    assert.deepEqual(
        content.pages.map(({ lead }) => `${lead.value} ${lead.label}`),
        [
            '48 biljaka posađeno u tvom vrtu',
            '84 zalijevanja u tvom vrtu',
            '14 berbi iz tvog vrta',
            '142 dana s dnevnom nagradom',
        ],
    );
    for (const { facts, id } of content.pages) {
        assert.ok(facts.length >= 2 && facts.length <= 5, id);
    }
    assert.equal(content.card.facts.length, 6);
    assertNothingRevealed(content, 'full');
});

test('nothing at all still makes a short, warm recap', () => {
    const zeros = Object.fromEntries(statIds.map((id) => [id, 0]));
    for (const stats of [noStats, zeros]) {
        const content = build(stats);

        assert.deepEqual(content.pages, []);
        assert.deepEqual(content.card.facts, []);
        assert.equal(
            content.opening.membership?.replaceAll('\u00a0', ' '),
            'S Gredicama si 1 godinu i 3 mjeseca.',
        );
        assert.match(content.closing.title, /Hvala ti/u);
        assert.match(content.closing.wish, /još plodniju novu godinu!/u);
        assert.equal(
            content.share.text,
            'Moja 2026. u Gredicama. Neka ti 2027. bude još plodnija!',
        );
        assertNothingRevealed(content, 'nothing');
    }
});

test('every number on its own makes one page that names only that', () => {
    const expected: Record<StatId, string> = {
        plantsSown: 'Sadnja',
        plantKinds: 'Sadnja',
        raisedBeds: 'Vrt',
        blocksPlaced: 'Vrt',
        waterings: 'Njega',
        weedings: 'Njega',
        careTasks: 'Njega',
        photos: 'Njega',
        harvests: 'Berba',
        deliveries: 'Dostava',
        pickups: 'Preuzimanje',
        activeDays: 'Igra',
        longestStreak: 'Igra',
        sunflowersEarned: 'Igra',
        achievements: 'Igra',
        adventDays: 'Igra',
        suncokretQuestions: 'Igra',
        gardenLikes: 'Zajednica',
        communityEdits: 'Zajednica',
    };
    for (const id of statIds) {
        for (const count of [2, 5, 11, 21, 1234]) {
            const content = build({ [id]: count });

            assert.deepEqual(titles(content), [expected[id]], id);
            assert.equal(content.pages[0]?.lead.id, id);
            assert.deepEqual(content.pages[0]?.facts, [], id);
            assert.deepEqual(
                content.card.facts.map((fact) => fact.id),
                [id],
            );
            assertNothingRevealed(content, `${id} ${count}`);
        }
    }
});

test('a heading does not promise what is not there', () => {
    const cases: [Partial<NewYearRecapStats>, string][] = [
        [{ plantsSown: 4, raisedBeds: 1 }, 'Vrt i sadnja'],
        [{ raisedBeds: 1, blocksPlaced: 4 }, 'Vrt'],
        [{ harvests: 2, deliveries: 1 }, 'Berba i dostava'],
        [{ harvests: 2, pickups: 1 }, 'Berba i preuzimanje'],
        [{ deliveries: 2, pickups: 1 }, 'Dostava i preuzimanje'],
        [{ activeDays: 9, longestStreak: 4 }, 'Igra'],
        [{ activeDays: 9, achievements: 1 }, 'Igra'],
        [{ activeDays: 9, gardenLikes: 1 }, 'Igra i zajednica'],
        [{ communityEdits: 1, gardenLikes: 1 }, 'Zajednica'],
    ];
    for (const [stats, title] of cases) {
        assert.deepEqual(titles(build(stats)), [title]);
    }
});

test('numbers and nouns agree', () => {
    const label = (id: StatId, count: number) => {
        const page = build({ [id]: count }).pages[0];
        return `${page?.lead.value} ${page?.lead.label}`;
    };
    const plants = (count: number) => label('plantsSown', count);
    assert.equal(plants(1), '1 biljka posađena u tvom vrtu');
    assert.equal(plants(2), '2 biljke posađene u tvom vrtu');
    assert.equal(plants(4), '4 biljke posađene u tvom vrtu');
    assert.equal(plants(5), '5 biljaka posađeno u tvom vrtu');
    for (const count of [11, 12, 13, 14, 20, 111, 112]) {
        assert.equal(plants(count), `${count} biljaka posađeno u tvom vrtu`);
    }
    assert.equal(plants(21), '21 biljka posađena u tvom vrtu');
    assert.equal(plants(22), '22 biljke posađene u tvom vrtu');
    assert.equal(plants(101), '101 biljka posađena u tvom vrtu');
    assert.equal(plants(1021), '1.021 biljka posađena u tvom vrtu');

    assert.equal(label('deliveries', 22), '22 dostave do tvojih vrata');
    assert.equal(label('deliveries', 12), '12 dostava do tvojih vrata');
    assert.equal(label('weedings', 1), '1 put je uklonjen korov');
    assert.equal(label('weedings', 3), '3 puta je uklonjen korov');
    assert.equal(label('activeDays', 21), '21 dan s dnevnom nagradom');
    assert.equal(
        label('sunflowersEarned', 1_234_567),
        '1.234.567 suncokreta u nagradama',
    );
});

test('small numbers that say nothing are left out', () => {
    assert.deepEqual(build({ plantKinds: 1 }).pages, []);
    assert.deepEqual(build({ longestStreak: 1 }).pages, []);
    assert.equal(build({ longestStreak: 2 }).pages.length, 1);
    // Damaged data is treated like a number that could not be read.
    for (const count of [-3, 0.4, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.deepEqual(build({ harvests: count }).pages, []);
    }
});

test('all jobs together show only when they add something', () => {
    const hasTotal = (stats: Partial<NewYearRecapStats>) => {
        const content = build(stats);
        return [
            ...content.pages.flatMap(({ facts, lead }) => [lead, ...facts]),
            ...content.card.facts,
        ].some(({ id }) => id === 'careTasks');
    };
    assert.equal(hasTotal({ waterings: 5, careTasks: 5 }), false);
    assert.equal(
        hasTotal({ waterings: 5, weedings: 2, harvests: 3, careTasks: 10 }),
        false,
    );
    assert.equal(
        hasTotal({ waterings: 5, weedings: 2, harvests: 3, careTasks: 11 }),
        true,
    );
    assert.equal(hasTotal({ careTasks: 4 }), true);
});

test('the favourite plant needs at least two sowings', () => {
    const favourite = (count: number, name = 'Rajčica') =>
        build(
            { plantsSown: 12 },
            { topPlant: { name, count } },
        ).pages[0]?.facts.find(({ id }) => id === 'topPlant');
    assert.equal(favourite(1), undefined);
    assert.equal(favourite(3, '  '), undefined);
    assert.equal(favourite(2)?.after, '(2 sadnje)');
    assert.equal(favourite(5)?.after, '(5 sadnji)');
    assert.equal(favourite(21)?.after, '(21 sadnja)');

    // It can also carry the page when the total could not be read.
    const alone = build({}, { topPlant: { name: 'Mrkva', count: 3 } });
    assert.deepEqual(titles(alone), ['Sadnja']);
    assert.equal(alone.pages[0]?.lead.label, 'sadnje biljke Mrkva');
    assert.deepEqual(alone.pages[0]?.facts, []);
});

test('the busiest month joins care, or the garden without it', () => {
    const monthPage = (stats: Partial<NewYearRecapStats>, month: number) =>
        build(stats, { busiestMonth: month }).pages.find(({ facts }) =>
            facts.some(({ id }) => id === 'busiestMonth'),
        );
    const inCare = monthPage({ plantsSown: 4, waterings: 3 }, 5);
    assert.equal(inCare?.id, 'care');
    assert.equal(inCare?.facts.at(-1)?.strong, 'svibnju');
    assert.equal(monthPage({ plantsSown: 4 }, 12)?.id, 'garden');
    assert.equal(monthPage({ plantsSown: 4 }, 0), undefined);
    assert.equal(monthPage({ plantsSown: 4 }, 13), undefined);
    // One job in the whole year does not make a month busy.
    assert.equal(monthPage({ waterings: 1 }, 5), undefined);
    assert.deepEqual(build({}, { busiestMonth: 5 }).pages, []);
});

test('comparisons appear only when they are true', () => {
    const note = (id: StatId, count: number) =>
        newYearRecapFactCopy[id].note(count);
    assert.doesNotMatch(note('waterings', 53), /tjedana/u);
    assert.match(note('waterings', 54), /više .* nego što godina ima tjedana/u);
    assert.doesNotMatch(note('harvests', 12), /mjesečno/u);
    assert.match(note('harvests', 13), /više od jedne berbe mjesečno/u);
    assert.doesNotMatch(note('activeDays', 53), /prosjeku/u);
    assert.match(note('activeDays', 54), /češće nego jednom tjedno/u);
    assert.match(note('activeDays', 121), /češće nego jednom tjedno/u);
    assert.match(note('activeDays', 122), /češće nego svaki treći dan/u);
    assert.match(note('activeDays', 182), /svaki treći dan/u);
    assert.match(note('activeDays', 183), /više od pola godine/u);
});

test('a first year and a start after midnight have their own words', () => {
    assert.equal(build().opening.firstYear, null);
    const firstYear = build({}, { memberSince: '2026-05-02T10:00:00Z' });
    assert.equal(
        firstYear.opening.firstYear,
        '2026. je tvoja prva godina s nama!',
    );
    // They may have been here for a day, so nobody thanks them for a year.
    assert.equal(firstYear.closing.title, 'Hvala ti što si dio Gredica!');
    assert.equal(build().closing.title, 'Hvala ti na godini u Gredicama!');

    const newcomer = {
        ...sampleNewYearRecap,
        memberSince: '2027-01-01T09:00:00Z',
        topPlant: null,
        busiestMonth: null,
        stats: noStats,
    };
    const content = createNewYearRecapContent(newcomer, {
        now: new Date('2027-01-02T20:00:00+01:00'),
    });
    assert.equal(content.opening.title, 'Tvoj početak u Gredicama');
    assert.equal(content.card.title, 'Moj početak u Gredicama');
    assert.doesNotMatch(content.closing.title, /godini/u);
    assertNothingRevealed(content, 'newcomer');

    // Invited after midnight into an account that had a whole year.
    const invited = createNewYearRecapContent(
        { ...sampleNewYearRecap, memberSince: newcomer.memberSince },
        { now: new Date('2027-01-02T20:00:00+01:00') },
    );
    assert.equal(invited.opening.title, 'Tvoja 2026. u Gredicama');
    assert.equal(invited.closing.title, 'Hvala ti što si dio Gredica!');
});

test('an unreadable join date only drops the membership', () => {
    const content = build({ harvests: 3 }, { memberSince: 'nije datum' });
    assert.equal(content.opening.membership, null);
    assert.equal(content.card.membership, null);
    assert.equal(content.pages.length, 1);
});

test('the shared text names the best three and links to Gredice', () => {
    const { share } = createNewYearRecapContent(sampleNewYearRecap, { now });
    assert.equal(
        share.text,
        'Moja 2026. u Gredicama: 48 posađenih biljaka, 14 berbi i 84 zalijevanja. Neka ti 2027. bude još plodnija!',
    );
    assert.equal(share.url, 'https://www.gredice.com');
    assert.equal(
        createNewYearRecapContent(sampleNewYearRecap, {
            now,
            publicGardenUrl: 'https://www.gredice.com/vrtovi/7',
        }).share.url,
        'https://www.gredice.com/vrtovi/7',
    );
    assert.match(
        build({ harvests: 1, deliveries: 1 }).share.text,
        /: 1 berba i 1 dostava\. /u,
    );
});

/** A small repeatable generator, so a failure can be run again. */
function createRandom(seed: number) {
    let state = seed;
    return () => {
        state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
        return state / 2_147_483_648;
    };
}

test('no random year ever shows a zero or what is missing', () => {
    const random = createRandom(2027);
    const randomCount = () => {
        const kind = random();
        if (kind < 0.25) return null;
        if (kind < 0.5) return 0;
        if (kind < 0.75) return Math.ceil(random() * 4);
        return Math.ceil(random() * 3000);
    };
    for (let run = 0; run < 3000; run += 1) {
        const recap: NewYearRecap = {
            year: 2026,
            memberSince: new Date(
                Date.UTC(2021, 0, 1) + random() * 6 * 365.25 * 86_400_000,
            ).toISOString(),
            topPlant:
                random() < 0.5
                    ? null
                    : { name: 'Salata', count: randomCount() ?? 0 },
            busiestMonth: random() < 0.3 ? null : Math.floor(random() * 13),
            stats: { ...noStats },
        };
        for (const id of statIds) recap.stats[id] = randomCount();
        const content = createNewYearRecapContent(recap, { now });
        const note = `run ${run}: ${JSON.stringify(recap)}`;

        assertNothingRevealed(content, note);
        assert.ok(content.pages.length <= 4, note);
        assert.ok(content.card.facts.length <= 6, note);
        for (const { facts, lead } of content.pages) {
            assert.ok(facts.length <= 5, note);
            const ids = [lead.id, ...facts.map(({ id }) => id)];
            assert.equal(new Set(ids).size, ids.length, note);
        }
    }
});
