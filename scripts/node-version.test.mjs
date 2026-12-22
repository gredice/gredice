import assert from 'node:assert/strict';
import test from 'node:test';
import { isSupportedNode, minimumNode } from './node-version.mjs';

test('workspace tooling rejects vulnerable Node releases and prereleases', () => {
    for (const version of ['26.14.0', '26.15.0', '26.15.1-rc.1', '26.x', '27.0.0']) {
        assert.equal(isSupportedNode(version), false, version);
    }
});

test('workspace tooling accepts the CI pin and later patches and minors on the same major', () => {
    const [major, minor, patch] = minimumNode.split('.').map(Number);
    assert.equal(isSupportedNode(minimumNode), true);
    assert.equal(isSupportedNode(`${major}.${minor}.${patch + 1}`), true);
    assert.equal(isSupportedNode(`${major}.${minor + 1}.0`), true);
});
