import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.TZ = 'UTC';

const saved: { startAt: Date; endAt: Date }[] = [];

mock.module('@gredice/storage', {
    namedExports: {
        createOutletOffer: async (offer: { startAt: Date; endAt: Date }) => {
            saved.push(offer);
            return 7;
        },
        getOutletOffer: async () => ({ reservedQuantity: 0, soldQuantity: 0 }),
        updateOutletOffer: async (
            _id: number,
            offer: { startAt: Date; endAt: Date },
        ) => {
            saved.push(offer);
        },
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('next/navigation', {
    namedExports: {
        redirect: (path: string) => {
            throw new Error(`redirect ${path}`);
        },
    },
});
mock.module('../../../lib/auth/auth.ts', {
    namedExports: { auth: async () => {} },
});

const { createOutletOfferAction, updateOutletOfferAction } = await import(
    './actions.ts'
);

function offerForm(startAt: string, endAt: string) {
    const data = new FormData();
    data.set('plantSortId', '42');
    data.set('sowingDate', '2026-12-01');
    data.set('outletPrice', '2.50');
    data.set('quantity', '3');
    data.set('startAt', startAt);
    data.set('endAt', endAt);
    return data;
}

test.beforeEach(() => {
    saved.length = 0;
});

test('an offer is saved at the exact moment the form sent', async () => {
    const form = offerForm(
        '2026-12-28T07:00:00.000Z',
        '2027-01-04T07:00:00.000Z',
    );
    await assert.rejects(createOutletOfferAction(form), /redirect .*\/7$/);
    await assert.rejects(updateOutletOfferAction(7, form), /redirect .*\/7$/);

    assert.deepEqual(
        saved.map(({ startAt, endAt }) => [
            startAt.toISOString(),
            endAt.toISOString(),
        ]),
        [
            ['2026-12-28T07:00:00.000Z', '2027-01-04T07:00:00.000Z'],
            ['2026-12-28T07:00:00.000Z', '2027-01-04T07:00:00.000Z'],
        ],
    );
});

test('a time without a zone is refused instead of read on the server clock', async () => {
    await assert.rejects(
        createOutletOfferAction(
            offerForm('2026-12-28T08:00', '2027-01-04T07:00:00.000Z'),
        ),
        /Početak ponude: vrijeme nije ispravno/,
    );
    await assert.rejects(
        updateOutletOfferAction(
            7,
            offerForm('2026-12-28T07:00:00.000Z', '2027-01-04T08:00'),
        ),
        /Kraj ponude: vrijeme nije ispravno/,
    );
    await assert.rejects(
        createOutletOfferAction(offerForm('2026-12-28T07:00:00.000Z', '')),
        /Kraj ponude mora biti valjan datum/,
    );
    assert.deepEqual(saved, []);
});
