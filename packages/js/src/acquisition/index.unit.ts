import assert from 'node:assert/strict';
import test from 'node:test';
import {
    acceptsTracking,
    acquisitionProperties,
    allowsAcquisition,
    firstTouch,
    gardenDestination,
    gardenTouch,
    initialAcquisition,
    pageGroup,
    parseAcquisition,
} from './index';

test('organic first touch survives internal links and the garden handoff without query strings', () => {
    const store = new Map<string, string>();
    const tab = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
            store.set(k, v);
        },
        removeItem: (k: string) => {
            store.delete(k);
        },
    };
    const touch = initialAcquisition(
        new URL('https://www.gredice.com/biljke/rajcica?email=private#address'),
        'https://www.google.hr/search?q=private',
    );
    assert.equal(touch, 'tomato.organic');
    assert.equal(firstTouch(tab, touch, true, 1), touch);
    assert.equal(firstTouch(tab, 'pricing.direct', true, 2), touch);
    const destination = gardenDestination(
        'https://vrt.gredice.com/?prijava=1',
        'https://vrt.gredice.com',
        touch,
    );
    assert.ok(destination);
    assert.equal(gardenTouch(new URL(destination).hash), touch);
    assert.deepEqual(acquisitionProperties(touch), {
        channel: 'organic',
        content_id: 'tomato',
        page_group: 'plants',
        $process_person_profile: false,
        $geoip_disable: true,
    });
    // Clicks within a mounted page read the existing visit without reseeding it.
    assert.equal(firstTouch(tab, undefined, true, 1800000), touch);
    assert.equal(firstTouch(tab, undefined, true, 1800001), undefined);
    assert.equal(firstTouch(tab, undefined, true, 1800002), undefined);
    assert.equal(store.size, 0);
    assert.equal(firstTouch(tab, 'home.direct', true, 1800003), 'home.direct');
    assert.equal(firstTouch(tab, touch, false), undefined);
    assert.equal(store.size, 0);
    for (const url of [
        'https://vrt.gredice.com.private.test',
        'https://vrt.gredice.com/#token=private',
        'https://example.test/',
    ])
        assert.equal(
            gardenDestination(url, 'https://vrt.gredice.com', touch),
            undefined,
        );
});
test('unknown paths, paid search, internal navigation and consent are classified without identifiers', () => {
    const url = new URL(
        'https://www.gredice.com/korisnici/private?gclid=private',
    );
    assert.equal(
        initialAcquisition(url, 'https://www.google.com/'),
        'other.paid',
    );
    url.search = '';
    assert.equal(
        initialAcquisition(url, 'https://www.gredice.com/sjetva'),
        'other.unknown',
    );
    assert.equal(
        initialAcquisition(url, 'https://google.com.attacker.test/'),
        'other.referral',
    );
    for (const bad of [
        'plant.secret',
        '__proto__.organic',
        'tomato.organic?q=private',
        'tomato.organic.private',
        'guest@example.test',
        null,
        {},
    ])
        assert.equal(parseAcquisition(bad), undefined);
    const allowed = { has_opted_out_capturing: () => false };
    assert.ok(allowsAcquisition(allowed, {}));
    assert.ok(!allowsAcquisition(undefined, {}));
    assert.ok(!allowsAcquisition({ has_opted_out_capturing: () => true }, {}));
    assert.ok(!allowsAcquisition(allowed, { globalPrivacyControl: true }));
    assert.ok(!allowsAcquisition(allowed, { doNotTrack: '1' }));
    assert.ok(!acceptsTracking({ get: (k) => (k === 'sec-gpc' ? '1' : null) }));
    assert.equal(pageGroup('/cjenik'), 'service');
    assert.equal(pageGroup('/novosti/sto-saditi-u-ozujku'), 'seasonal');
});
