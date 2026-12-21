import assert from 'node:assert/strict';
import test from 'node:test';
import {
    messagePartKeys,
    suncokretChatItemIds,
    suncokretThinkingItemId,
} from './suncokretChatUtils';

test('a streamed text part keeps its key while its text grows', () => {
    const early = messagePartKeys([
        { type: 'step-start' },
        { type: 'text', text: 'Bok' },
    ]);
    const later = messagePartKeys([
        { type: 'step-start' },
        { type: 'text', text: 'Bok! Za kišu pripremi vrt tako da …' },
    ]);
    assert.deepEqual(early, later);
});

test('text parts are keyed by their place, tool parts by their call', () => {
    assert.deepEqual(
        messagePartKeys([
            { type: 'text', text: 'Prvo' },
            { type: 'tool-addToCart', toolCallId: 'call-1' },
            { type: 'text', text: 'Drugo' },
            { type: 'reasoning', id: 'r-1', text: '…' },
        ]),
        ['text:#0', 'tool-addToCart:call-1', 'text:#1', 'reasoning:r-1'],
    );
});

test('repeated IDs and unknown parts still get unique keys', () => {
    assert.deepEqual(
        messagePartKeys([
            { type: 'data-x', id: 'same' },
            { type: 'data-x', id: 'same' },
            null,
            'odd',
        ]),
        ['data-x:same', 'data-x:same:1', 'part:#0', 'part:#1'],
    );
});

test('the reply to a question is in the slot the thinking pill used', () => {
    const thinkingSlot = suncokretThinkingItemId([{ id: 'q1', role: 'user' }]);
    const [, replySlot] = suncokretChatItemIds([
        { id: 'q1', role: 'user' },
        { id: 'a1', role: 'assistant' },
    ]);
    assert.equal(replySlot, thinkingSlot);
    assert.equal(replySlot, 'reply:q1');
});

test('only the message right after a question takes its reply slot', () => {
    assert.deepEqual(
        suncokretChatItemIds([
            { id: 'seed-0', role: 'assistant' },
            { id: 'q1', role: 'user' },
            { id: 'a1', role: 'assistant' },
            { id: 'a2', role: 'assistant' },
            { id: 'q2', role: 'user' },
        ]),
        ['seed-0', 'q1', 'reply:q1', 'a2', 'q2'],
    );
});

test('thinking with no question before it has a slot of its own', () => {
    assert.equal(suncokretThinkingItemId([]), 'suncokret-loading');
    assert.equal(
        suncokretThinkingItemId([{ id: 'seed-0', role: 'assistant' }]),
        'suncokret-loading',
    );
});
