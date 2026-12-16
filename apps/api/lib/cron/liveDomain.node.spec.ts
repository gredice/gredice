import assert from 'node:assert/strict';
import test from 'node:test';
import { domainSignature } from '@gredice/js/liveActivity';
import { publishLiveDomain } from './liveDomain';

test('only an exact signed delivery receipt clears the selected markers', async () => {
    const publication = { version: '123', cutoff: Date.now(), events: [] };
    const markers = [2n, 6n];
    const receipts: bigint[][] = [];
    const deps = {
        prepare: async () => ({ publication, markers }),
        acknowledge: async (ids: bigint[]) => {
            receipts.push(ids);
        },
        send: async () => new Response('122'),
    };
    assert.equal((await publishLiveDomain('test', deps)).status, 503);
    assert.equal(
        (
            await publishLiveDomain('test', {
                ...deps,
                send: async () => {
                    throw new Error('lost ACK');
                },
            })
        ).status,
        503,
    );
    assert.equal(
        (
            await publishLiveDomain('test', {
                ...deps,
                send: async () => new Response('123', { status: 503 }),
            })
        ).status,
        503,
    );
    assert.deepEqual(receipts, []);
    const result = await publishLiveDomain('test', {
        ...deps,
        send: async (url, init) => {
            assert.equal(url, 'https://status.gredice.com/api/live/domain');
            assert.equal(init?.redirect, 'error');
            assert.equal(init?.body, JSON.stringify(publication));
            assert.equal(
                new Headers(init?.headers).get('x-status-domain'),
                domainSignature('test', JSON.stringify(publication)),
            );
            return new Response('123');
        },
    });
    assert.equal(result.status, 200);
    assert.deepEqual(receipts, [markers]);
});
