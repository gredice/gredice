import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    type GameAnalyticsProperties,
    GameAnalyticsProvider,
    useGameAnalytics,
} from './GameAnalyticsContext';

function EmitEvent({
    eventName,
    properties,
}: {
    eventName: string;
    properties?: GameAnalyticsProperties;
}) {
    useGameAnalytics().track(eventName, properties);
    return null;
}

function captureEvent(eventName: string, properties?: GameAnalyticsProperties) {
    const events: [string, GameAnalyticsProperties | undefined][] = [];
    renderToStaticMarkup(
        createElement(
            GameAnalyticsProvider,
            { capture: (name, data) => events.push([name, data]) },
            createElement(EmitEvent, { eventName, properties }),
        ),
    );
    assert.equal(events.length, 1);
    assert.equal(events[0][0], eventName);
    return events[0][1];
}

test('garden switches omit both identities and custom names at capture', () => {
    assert.deepEqual(
        captureEvent('game_garden_switched', {
            user_id: 'user',
            account_id: 'account',
            from_garden_id: 21,
            to_garden_id: 35,
            to_garden_name: 'My private garden',
            to_account_id: 'other account',
            fromAccountId: 'original account',
            display_name: 'Private name',
            email: 'private@example.test',
            switched_account: false,
            missing: undefined,
        }),
        { switched_account: false },
    );
});

test('player-owned rows are removed without stripping gameplay and performance fields', () => {
    const publicFields = {
        plant_id: 23,
        operation_id: 56,
        plant_sort_id: 42,
        outlet_offer_id: 91,
        block_name: 'GardenBox',
        load_attempt_id: 'attempt',
        step_id: 0,
        outcome: null,
    };
    assert.deepEqual(
        captureEvent('game_cart_item_removed', {
            ...publicFields,
            garden_id: 42,
            raised_bed_id: 26,
            raisedBedName: 'Private bed',
            block_id: 'block',
            notification_id: 11,
            cart_item_id: 'cart item',
            item_id: 123,
        }),
        publicFields,
    );
    assert.deepEqual(captureEvent('game_catalog_viewed', { item_id: 123 }), {
        item_id: 123,
    });
    assert.equal(
        captureEvent('game_notification_opened', { notification_id: 11 }),
        undefined,
    );
    assert.equal(captureEvent('game_scene_load_finished'), undefined);
});
