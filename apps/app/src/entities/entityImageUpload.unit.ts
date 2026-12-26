import assert from 'node:assert/strict';
import test from 'node:test';
import { entityImageUploadMetadata } from './entityImageUpload';

test('catalogue replacements get distinct, write-once URLs with a 31-day cache lifetime', () => {
    const file = new File(['image'], 'Žuta paprika.PNG', { type: 'image/png' });
    const first = entityImageUploadMetadata(file);
    const replacement = entityImageUploadMetadata(file);

    assert.match(
        first.Key,
        /^entity-attributes\/[0-9a-f-]{36}-zuta-paprika\.png$/u,
    );
    assert.notEqual(first.Key, replacement.Key);
    assert.equal(first.IfNoneMatch, '*');
    assert.equal(first.CacheControl, 'public, max-age=2678400, immutable');
    assert.equal(first.ContentType, 'image/png');
});

test('the uploaded filename cannot move an image outside the catalogue prefix', () => {
    const upload = entityImageUploadMetadata(
        new File(['image'], '../moj vrt/paket.bin', { type: 'image/webp' }),
    );
    assert.match(
        upload.Key,
        /^entity-attributes\/[0-9a-f-]{36}-moj-vrt-paket\.webp$/u,
    );
});
