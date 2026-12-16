import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    reflowWoodenSignDraft,
    undoExtraWoodenSignRow,
} from './woodenSignDraft';

/** Marks the caret with `|`, for input and for the result. */
function reflow(marked: string) {
    const result = reflowWoodenSignDraft(
        marked.replace('|', ''),
        marked.indexOf('|'),
    );
    return `${result.value.slice(0, result.caret)}|${result.value.slice(result.caret)}`;
}

describe('reflowWoodenSignDraft', () => {
    it('leaves text that fits, and its caret, alone', () => {
        assert.equal(reflow('DOB|RO\nDOŠLI'), 'DOB|RO\nDOŠLI');
        assert.equal(reflow('DOBRO\n|DOŠLI'), 'DOBRO\n|DOŠLI');
    });

    it('keeps the caret after a character typed into a full row', () => {
        assert.equal(reflow('ABX|CDEFGHIJKL\nOLD'), 'ABX|CDEFGHIJK\nLOLD');
        assert.equal(reflow('ABCDEFGHIJKLM|'), 'ABCDEFGHIJKL\nM|');
        assert.equal(
            reflow('ABCDEFGHIJKL\nMX|NOPQRSTUVWX'),
            'ABCDEFGHIJKL\nMX|NOPQRSTUVW',
        );
    });

    it('moves the caret with whole graphemes', () => {
        assert.equal(reflow('12345678901👩‍🌾A|B\nC'), '12345678901👩‍🌾\nA|BC');
    });

    it('keeps the caret inside text that was cut off', () => {
        assert.equal(reflow('A\nB\nC|'), 'A\nB|');
    });
});

describe('undoExtraWoodenSignRow', () => {
    it('allows a break that fits', () => {
        assert.equal(undoExtraWoodenSignRow('ABCD\nEF', 'ABCDEF', 5), null);
        assert.equal(undoExtraWoodenSignRow('AB\nLD', 'ABC\nOLD', 3), null);
    });

    it('restores the caret, or the text the break replaced', () => {
        assert.deepEqual(
            undoExtraWoodenSignRow('ABCD\nEF\nOLD', 'ABCDEF\nOLD', 5),
            { end: 4, start: 4 },
        );
        assert.deepEqual(
            undoExtraWoodenSignRow('AB\nEF\nOLD', 'ABCDEF\nOLD', 3),
            { end: 4, start: 2 },
        );
    });
});
