import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createChangeSaver } from './changeSaver';

/** A field that shows `Visina`, on a server that answers when told to. */
function openField() {
    const saver = createChangeSaver('Visina');
    const sent: (string | null)[] = [];
    return {
        load: saver.load,
        sent,
        /** Leaves the field with this text. The save runs until answered. */
        leave(value: string | null) {
            const answer = Promise.withResolvers<void>();
            const saved = saver.save(value, () => {
                sent.push(value);
                return answer.promise;
            });
            return {
                async accept() {
                    answer.resolve();
                    await saved;
                },
                async refuse() {
                    answer.reject(new Error('refused'));
                    await assert.rejects(saved, /refused/);
                },
            };
        },
    };
}

test('only a change is sent', async () => {
    const field = openField();
    field.leave('Visina');
    assert.deepEqual(field.sent, []);

    await field.leave('Visina biljke').accept();
    field.leave('Visina biljke');
    assert.deepEqual(field.sent, ['Visina biljke']);
});

test('the old text can be put back before the first save is done', async () => {
    const field = openField();
    const first = field.leave('Visina biljke');
    const second = field.leave('Visina');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina']);

    // The page then shows the answer to the first save for a moment.
    await first.accept();
    field.load('Visina biljke');
    field.leave('Visina biljke');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina', 'Visina biljke']);
    await second.accept();
});

test('after a failed save every text is sent, also the loaded one', async () => {
    const field = openField();
    // The server may have stored it before the connection was lost.
    await field.leave('Visina biljke').refuse();
    await field.leave('Visina').accept();
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina']);

    field.leave('Visina');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina']);

    await field.leave('Visina biljke').refuse();
    await field.leave('Visina biljke').accept();
    assert.deepEqual(field.sent.slice(2), ['Visina biljke', 'Visina biljke']);
});

test('a refreshed page tells what is stored after a failed save', async () => {
    const field = openField();
    await field.leave('Visina biljke').refuse();
    field.load('Visina biljke');
    field.leave('Visina biljke');
    assert.deepEqual(field.sent, ['Visina biljke']);

    field.leave('Visina');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina']);
});

test('the answer to an earlier save says nothing about a later failed one', async () => {
    const field = openField();
    const first = field.leave('Visina biljke');
    const second = field.leave('Visina ploda');
    await first.accept();
    await second.refuse();
    // The page shows the answer to the first save. The second may be stored.
    field.load('Visina biljke');
    field.leave('Visina biljke');
    assert.deepEqual(field.sent, [
        'Visina biljke',
        'Visina ploda',
        'Visina biljke',
    ]);
});

test('a refused save does not hide the later one from the next change', async () => {
    const field = openField();
    const first = field.leave('Visina biljke');
    const second = field.leave('Visina ploda');
    await first.refuse();
    field.leave('Visina ploda');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina ploda']);

    await second.accept();
    field.leave('Visina');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina ploda', 'Visina']);
});

test('after two failed saves the loaded text is sent too', async () => {
    const field = openField();
    const first = field.leave('Visina biljke');
    const second = field.leave('Visina ploda');
    await first.refuse();
    await second.refuse();
    field.leave('Visina');
    assert.deepEqual(field.sent, ['Visina biljke', 'Visina ploda', 'Visina']);
});

test('a value changed elsewhere can be replaced with the one before it', () => {
    const field = openField();
    field.load('Visina ploda');
    field.leave('Visina ploda');
    assert.deepEqual(field.sent, []);

    field.leave('Visina');
    assert.deepEqual(field.sent, ['Visina']);
});
