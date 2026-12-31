import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    deliveryRestoredCopy,
    deliverySlotChangedCopy,
} from './deliveryNotificationCopy';

// The server that writes the message may run on UTC.
process.env.TZ = 'UTC';

const winterSlot = {
    startAt: new Date('2027-01-04T09:00:00.000Z'),
    endAt: new Date('2027-01-04T11:00:00.000Z'),
};
const summerSlot = {
    startAt: new Date('2027-07-05T08:00:00.000Z'),
    endAt: new Date('2027-07-05T10:00:00.000Z'),
};

test('tells the customer the new slot in Zagreb time, in winter and summer', () => {
    const mode = 'delivery';
    assert.deepEqual(deliverySlotChangedCopy({ mode, slot: winterSlot }), {
        header: 'Termin dostave promijenjen',
        content:
            'Tvoj termin dostave je promijenjen. Novi termin: Ponedjeljak, 4. siječnja 2027. od 10:00 do 12:00.',
    });
    assert.equal(
        deliverySlotChangedCopy({ mode, slot: summerSlot }).content,
        'Tvoj termin dostave je promijenjen. Novi termin: Ponedjeljak, 5. srpnja 2027. od 10:00 do 12:00.',
    );
});

test('a restored delivery names its slot until the slot is over', () => {
    const now = new Date('2027-01-04T10:59:00.000Z');
    const slot = winterSlot;

    assert.deepEqual(deliveryRestoredCopy({ mode: 'delivery', now, slot }), {
        header: 'Dostava je ponovno potvrđena',
        content:
            'Tvoja dostava je ponovno potvrđena. Termin: Ponedjeljak, 4. siječnja 2027. od 10:00 do 12:00.',
    });
});

test('a restored delivery does not promise a slot that has passed', () => {
    const content =
        'Tvoja dostava je ponovno potvrđena. Novi termin javit ćemo ti naknadno.';

    assert.equal(
        deliveryRestoredCopy({
            mode: 'delivery',
            now: winterSlot.endAt,
            slot: winterSlot,
        }).content,
        content,
    );
    assert.equal(
        deliveryRestoredCopy({
            mode: 'delivery',
            now: winterSlot.startAt,
            slot: undefined,
        }).content,
        content,
    );
});

test('nobody who collects the order reads about a delivery', () => {
    const mode = 'pickup';

    assert.deepEqual(deliverySlotChangedCopy({ mode, slot: winterSlot }), {
        header: 'Termin preuzimanja promijenjen',
        content:
            'Tvoj termin preuzimanja je promijenjen. Novi termin: Ponedjeljak, 4. siječnja 2027. od 10:00 do 12:00.',
    });
    assert.deepEqual(
        deliveryRestoredCopy({
            mode,
            now: winterSlot.startAt,
            slot: winterSlot,
        }),
        {
            header: 'Preuzimanje je ponovno potvrđeno',
            content:
                'Tvoje preuzimanje je ponovno potvrđeno. Termin: Ponedjeljak, 4. siječnja 2027. od 10:00 do 12:00.',
        },
    );
    assert.equal(
        deliveryRestoredCopy({ mode, now: winterSlot.endAt, slot: undefined })
            .content,
        'Tvoje preuzimanje je ponovno potvrđeno. Novi termin javit ćemo ti naknadno.',
    );
});
