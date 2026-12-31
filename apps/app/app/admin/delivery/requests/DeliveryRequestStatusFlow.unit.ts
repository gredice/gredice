import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextStatusNotifiesCustomer } from './DeliveryRequestStatusFlow';

const slot = {
    id: 1,
    startAt: '2027-01-04T09:00:00.000Z',
    endAt: '2027-01-04T11:00:00.000Z',
};

test('only "Spreman" on a delivery with a slot messages the customer', () => {
    assert.equal(
        nextStatusNotifiesCustomer({
            state: 'preparing',
            mode: 'delivery',
            slot,
        }),
        true,
    );

    // The email is built only for a delivery that has a slot.
    assert.equal(
        nextStatusNotifiesCustomer({
            state: 'preparing',
            mode: 'pickup',
            slot,
        }),
        false,
    );
    assert.equal(
        nextStatusNotifiesCustomer({
            state: 'preparing',
            mode: 'delivery',
            slot: undefined,
        }),
        false,
    );

    for (const state of ['pending', 'confirmed', 'ready', 'cancelled']) {
        assert.equal(
            nextStatusNotifiesCustomer({ state, mode: 'delivery', slot }),
            false,
            state,
        );
    }
});
