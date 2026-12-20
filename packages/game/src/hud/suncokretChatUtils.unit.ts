import assert from 'node:assert/strict';
import test from 'node:test';
import { messagePartKeys } from './suncokretChatUtils';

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
