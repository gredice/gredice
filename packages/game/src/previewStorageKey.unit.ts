import assert from 'node:assert/strict';
import test from 'node:test';
import { previewStorageKey } from './previewStorageKey';

test('preview layer toggles and tutorial dismissals leave normal browser preferences intact', () => {
    const savedPreferences = new Map<string, string>();
    for (const key of [
        'gredice:raised-bed-field-layer-preferences',
        'game-controls-tooltip-v1',
        'hapticDisabled',
    ]) {
        const gardenKey = previewStorageKey(key, false);
        const debugKey = previewStorageKey(key, true);
        savedPreferences.set(gardenKey, 'regular');
        assert.equal(savedPreferences.get(debugKey), undefined);
        savedPreferences.set(debugKey, 'preview');

        assert.equal(gardenKey, key);
        assert.equal(savedPreferences.get(gardenKey), 'regular');
        assert.equal(savedPreferences.get(debugKey), 'preview');
    }
});
