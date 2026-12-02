import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RaisedBedOnboardingPlanPlacement } from './raisedBedOnboardingLayouts';
import {
    buildRaisedBedOnboardingPlan,
    raisedBedOnboardingFirstDraftDate,
} from './raisedBedOnboardingPlan';

function placement(
    positionIndex: number,
    label: string,
    options: {
        price?: number;
        sortPrice?: number;
        sowing?: { start: number; end: number }[];
    },
): RaisedBedOnboardingPlanPlacement {
    return {
        positionIndex,
        cropDetails: {
            label,
            sortName: label,
            sortId: positionIndex + 1,
            sort: {
                id: positionIndex + 1,
                prices: { perPlant: options.sortPrice },
                information: {
                    plant: {
                        calendar: { sowing: options.sowing },
                        prices: { perPlant: options.price },
                    },
                },
            },
        },
    };
}

test('starter plan starts tomorrow in Zagreb while storing dates at UTC midnight', () => {
    for (const [now, tomorrow] of [
        ['2026-12-31T22:59:00Z', '2027-01-01T00:00:00.000Z'],
        ['2026-12-31T23:00:00Z', '2027-01-02T00:00:00.000Z'],
        ['2026-06-30T21:59:00Z', '2026-07-01T00:00:00.000Z'],
        ['2026-06-30T22:00:00Z', '2026-07-02T00:00:00.000Z'],
    ]) {
        assert.equal(
            raisedBedOnboardingFirstDraftDate(new Date(now)).toISOString(),
            tomorrow,
            now,
        );
    }
});

test('starter plan uses cart price precedence and finds each crop’s next calendar-based proposal', () => {
    const firstDraftDate = raisedBedOnboardingFirstDraftDate(
        new Date('2026-12-02T18:00:00Z'),
    );
    const plan = buildRaisedBedOnboardingPlan(
        [
            placement(0, 'Rajčica', {
                price: 2,
                sortPrice: 3.25,
                sowing: [{ start: 3, end: 5 }],
            }),
            placement(17, 'Salata', {
                price: 1.25,
                sowing: [{ start: 11, end: 1 }],
            }),
            placement(4, 'Luk', { price: 2.5 }),
        ],
        firstDraftDate,
    );
    assert.equal(plan.estimatedTotal, 7);
    assert.deepEqual(
        plan.placements.map(({ positionIndex, scheduledDate }) => [
            positionIndex,
            scheduledDate,
        ]),
        [
            [0, '2027-03-01T00:00:00.000Z'],
            [17, '2026-12-03T00:00:00.000Z'],
            [4, '2026-12-03T00:00:00.000Z'],
        ],
    );
    assert.deepEqual(
        plan.dates.map(({ crops, fromCalendar }) => [[...crops], fromCalendar]),
        [
            [['Salata'], true],
            [['Luk'], false],
            [['Rajčica'], true],
        ],
    );
});

test('starter plan exposes missing prices and dates outside the proposal horizon', () => {
    const plan = buildRaisedBedOnboardingPlan(
        [placement(0, 'Brokula', { sowing: [{ start: 7, end: 10 }] })],
        new Date('2026-12-03T00:00:00Z'),
    );
    assert.equal(plan.estimatedTotal, null);
    assert.equal(plan.dates.length, 1);
    assert.equal(plan.dates[0].fromCalendar, false);
    assert.equal(plan.placements[0].scheduledDate, '2026-12-03T00:00:00.000Z');
});
