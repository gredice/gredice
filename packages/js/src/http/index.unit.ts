import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPathBackslash } from './index';

test('detects literal and singly encoded backslashes anywhere in a path', () => {
    for (const pathname of [
        '/admin\\',
        '/admin%5C',
        '/kestenijada%5c',
        '/%5Cadmin',
        '/admin/%5c%5C/settings',
    ]) {
        assert.ok(hasPathBackslash(pathname), pathname);
    }

    for (const pathname of [
        '/',
        '/admin',
        '/kestenijada',
        '/admin/%255C',
        '/zeleni%20vrt/%C4%8Daj',
        '/unknown',
    ]) {
        assert.equal(hasPathBackslash(pathname), false, pathname);
    }
});
