import assert from 'node:assert/strict';
import test from 'node:test';
import {
    isNotSproutedRefundEligible,
    type NotSproutedPlanting,
    notSproutedConsequences,
    notSproutedRefundConfirmation,
} from './notSproutedRefund';

test('not-sprouted refund requires 15 complete days from actual sowing', () => {
    const sowed = new Date('2026-09-01T10:00:00Z');
    assert.equal(
        isNotSproutedRefundEligible(sowed, '2026-09-16T09:59:59Z'),
        false,
    );
    assert.equal(
        isNotSproutedRefundEligible(sowed, '2026-09-16T10:00:00Z'),
        true,
    );
    assert.equal(
        isNotSproutedRefundEligible(sowed, '2026-09-17T10:00:00Z'),
        true,
    );
    assert.equal(
        isNotSproutedRefundEligible(undefined, '2026-09-20T10:00:00Z'),
        false,
    );
    assert.equal(
        isNotSproutedRefundEligible('invalid', '2026-09-20T10:00:00Z'),
        false,
    );
    assert.equal(
        isNotSproutedRefundEligible(sowed, '2026-08-31T10:00:00Z'),
        false,
    );
    assert.match(
        notSproutedRefundConfirmation(sowed, '2026-09-16T10:00:00Z'),
        /Puni plaćeni iznos/,
    );
    assert.match(
        notSproutedRefundConfirmation(sowed, '2026-09-16T09:59:59Z'),
        /neće vratiti suncokrete/,
    );
});

test('recorded growth prevents the refund and explains the denial', () => {
    const sowed = '2026-09-01T10:00:00Z';
    const changedAt = '2026-09-20T10:00:00Z';
    assert.equal(isNotSproutedRefundEligible(sowed, changedAt, true), false);
    assert.match(
        notSproutedRefundConfirmation(sowed, changedAt, true),
        /već proklijala.*neće vratiti suncokrete/,
    );
});

const notified = 'Kupac će dobiti obavijest.';
const deducted = 'Farmeru se oduzima 50 % njegove cijene sijanja.';
const permanent = 'To se ne može poništiti, ni ako kasnije promijeniš stanje.';
const sowedPlanting: NotSproutedPlanting = {
    sowedAt: '2026-09-01T10:00:00Z',
    statusChanges: [{ status: 'planned' }, { status: 'sowed' }],
    purchase: { currency: 'sunflower', sunflowerAmount: 1200 },
};
const after15Days = '2026-09-16T10:00:00Z';

test('the admin sees the refund, the deduction and the message', () => {
    assert.deepEqual(notSproutedConsequences(sowedPlanting, after15Days), [
        'Kupac dobiva natrag plaćeni iznos: 1.200 🌻, najviše jednom po sadnji.',
        deducted,
        notified,
        permanent,
    ]);
    assert.deepEqual(
        notSproutedConsequences(
            {
                ...sowedPlanting,
                purchase: { currency: 'eur', euroAmountCents: 350 },
            },
            after15Days,
        ),
        [
            'Kupac dobiva natrag plaćeni iznos: 3.500 🌻, najviše jednom po sadnji.',
            deducted,
            notified,
            permanent,
        ],
    );
});

test('the admin sees why there is no refund and that nothing is deducted', () => {
    for (const [planting, changedAt, reason] of [
        [
            sowedPlanting,
            '2026-09-16T09:59:59Z',
            'od sijanja nije prošlo 15 punih dana',
        ],
        [
            {
                ...sowedPlanting,
                statusChanges: [
                    { status: 'sowed' },
                    { status: 'sprouted' },
                    { status: 'sowed' },
                ],
            },
            after15Days,
            'već je zapisano da je biljka proklijala',
        ],
        [
            { ...sowedPlanting, plantStatus: 'sprouted' },
            after15Days,
            'već je zapisano da je biljka proklijala',
        ],
        [
            { ...sowedPlanting, sowedAt: undefined },
            after15Days,
            'datum sijanja nije zapisan',
        ],
    ] satisfies [NotSproutedPlanting, string, string][]) {
        assert.deepEqual(notSproutedConsequences(planting, changedAt), [
            `Kupac ne dobiva povrat: ${reason}.`,
            'Farmeru se ništa ne oduzima.',
            notified,
        ]);
    }
});

test('a planting without a paid amount still costs the farmer', () => {
    assert.deepEqual(
        notSproutedConsequences(
            { ...sowedPlanting, purchase: { currency: 'inventory' } },
            after15Days,
        ),
        [
            'Kupac ne dobiva povrat: biljka je iz zalihe.',
            deducted,
            notified,
            permanent,
        ],
    );
    assert.deepEqual(
        notSproutedConsequences(
            {
                ...sowedPlanting,
                purchase: { currency: 'eur', euroAmountCents: 0 },
            },
            after15Days,
        ),
        [
            'Kupac ne dobiva povrat: sadnja nije plaćena.',
            deducted,
            notified,
            permanent,
        ],
    );
});

test('the admin gets no promise about an unknown amount or a repeated change', () => {
    assert.deepEqual(
        notSproutedConsequences(
            { ...sowedPlanting, purchase: undefined },
            after15Days,
        ),
        [
            'Kupac dobiva natrag plaćeni iznos u suncokretima (ako je zapisan), najviše jednom po sadnji.',
            deducted,
            notified,
            permanent,
        ],
    );
    for (const [statusChanges, condition] of [
        [[{ status: 'sowed' }, { status: 'notSprouted' }], 'Ako'],
        [undefined, 'Ako biljka prije nije proklijala i'],
    ] satisfies [NotSproutedPlanting['statusChanges'], string][]) {
        assert.deepEqual(
            notSproutedConsequences(
                { ...sowedPlanting, statusChanges },
                after15Days,
            ),
            [
                `${condition} povrat još nije obrađen, kupac dobiva natrag plaćeni iznos: 1.200 🌻.`,
                `${condition} odbitak još nije obrađen, farmeru se oduzima 50 % njegove cijene sijanja.`,
                notified,
                permanent,
            ],
        );
    }
});

test('play gardens and beds without a customer have no refund, deduction or message', () => {
    assert.deepEqual(
        notSproutedConsequences(
            { ...sowedPlanting, withoutEconomy: 'playGarden' },
            after15Days,
        ),
        ['Vrt za igru: nema povrata, odbitka farmeru ni obavijesti.'],
    );
    assert.deepEqual(
        notSproutedConsequences(
            { ...sowedPlanting, withoutEconomy: 'noCustomer' },
            after15Days,
        ),
        ['Gredica nema kupca: nema povrata, odbitka farmeru ni obavijesti.'],
    );
});
