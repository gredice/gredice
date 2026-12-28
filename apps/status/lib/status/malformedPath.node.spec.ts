import assert from 'node:assert/strict';
import test from 'node:test';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { GET } from '../../app/api/bad-request/route';
import { GET as probe } from '../../app/api/status/probe/route';
import proxy, { config } from '../../proxy';

test('Status rejects malformed paths before the live page or probes run', async () => {
    for (const url of ['/live%5C', '/api/status/probe%5c']) {
        assert.ok(unstable_doesMiddlewareMatch({ config, url }), url);
    }
    for (const response of [proxy(), GET()]) {
        assert.equal(response.status, 400);
        assert.equal(await response.text(), 'Bad Request');
    }
});

test('Status leaves query strings and probe authentication alone', async () => {
    const url = 'https://status.gredice.com/api/status/probe?q=%5C';
    assert.equal(unstable_doesMiddlewareMatch({ config, url }), false);
    assert.equal((await probe(new Request(url))).status, 401);
});
