import assert from 'node:assert/strict';
import test from 'node:test';
import { entityDeletionText } from './entityDeletionText';

test('deleting a record says how many records lose their link to it', () => {
    assert.equal(
        entityDeletionText(12),
        'Zapis i svi njegovi podaci nestat će iz direktorija i s javnih stranica. Na njega upućuje 12 zapisa, koji će izgubiti tu vezu. To se ne može poništiti.',
    );
    assert.match(entityDeletionText(1), /upućuje 1 zapis, koji/);
    assert.match(entityDeletionText(3), /upućuju 3 zapisa, koji/);
    assert.match(entityDeletionText(0), /Nijedan drugi zapis/);
});

test('an unknown number of links is not shown as none', () => {
    assert.match(entityDeletionText(undefined), /Provjeravamo/);
    assert.match(entityDeletionText(null), /Nije bilo moguće provjeriti/);
});
