import assert from 'node:assert/strict';
import test from 'node:test';
import { getWinterAdventLighting } from './winterAdventLighting';

test('winter scene phases follow the visual game clock', () => {
    assert.equal(getWinterAdventLighting(0.1).phase, 'night');
    assert.equal(getWinterAdventLighting(0.2).phase, 'dawn');
    assert.equal(getWinterAdventLighting(0.5).phase, 'day');
    assert.equal(getWinterAdventLighting(0.83).phase, 'dusk');
    assert.equal(getWinterAdventLighting(0.95).phase, 'night');
});

test('winter scene light stays within the range its colours mix over', () => {
    for (let step = 0; step <= 1000; step++) {
        const { daylight, night, style } = getWinterAdventLighting(step / 1000);
        assert.ok(daylight >= 0 && daylight <= 1);
        assert.ok(night >= 0 && night <= 1);
        assert.equal(style['--winter-daylight'], `${daylight * 100}%`);
        assert.equal(style['--winter-sun'], daylight);
        assert.equal(style['--winter-night'], night);
    }
});
