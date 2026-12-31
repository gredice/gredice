import assert from 'node:assert/strict';
import test from 'node:test';
import { attributeDeletionText } from './attributeDeletionText';

test('deleting an attribute says what disappears and what stays public', () => {
    assert.equal(
        attributeDeletionText('Biljke', 12),
        'Atribut i njegove vrijednosti nestat će iz zapisa tipa „Biljke” u administraciji. Popunjen je u 12 zapisa, a javne stranice i dalje ga mogu prikazivati. To se ne može poništiti.',
    );
    assert.match(attributeDeletionText('Biljke', 1), /Popunjen je u 1 zapisu,/);
    assert.match(attributeDeletionText('Biljke', 2), /Popunjen je u 2 zapisa,/);
});

test('deleting an attribute nobody filled in says so', () => {
    assert.equal(
        attributeDeletionText('Biljke', 0),
        'Atribut će nestati iz svih zapisa tipa „Biljke”. Nijedan zapis ga nema popunjenog. To se ne može poništiti.',
    );
});
