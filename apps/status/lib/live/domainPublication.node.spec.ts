import assert from 'node:assert/strict';
import test from 'node:test';
import { domainSignature } from '@gredice/js/liveActivity';
import { POST } from '../../app/api/live/domain/route';
import { parsePublication } from './azureDomainActivity';

test('production domain receiver rejects drift, replay, unknown fields and system events before I/O', async (t) => {
    const before = { ...process.env };
    t.after(() => {
        process.env = before;
    });
    const cutoff = Date.now();
    const event = {
        id: 'abcdefgh1234',
        type: 'garden.create',
        occurredAt: new Date(cutoff).toISOString(),
        lane: 1,
        intensity: 2,
    };
    const value = { version: '2', cutoff, events: [event] };
    const body = JSON.stringify(value);
    assert.deepEqual(parsePublication(body, cutoff), value);
    for (const invalid of [
        { ...value, raw: 1 },
        { ...value, events: [event, event] },
        ...[
            { private: 'x' },
            { type: 'user.private' },
            { type: 'github.push' },
            { id: '4' },
            { occurredAt: new Date(cutoff + 1).toISOString() },
        ].map((fields) => ({ ...value, events: [{ ...event, ...fields }] })),
    ])
        assert.throws(() => parsePublication(JSON.stringify(invalid), cutoff));
    assert.throws(() => parsePublication(body, cutoff + 91000));
    const request = (key = 'secret') =>
        new Request('https://status.gredice.com/api/live/domain', {
            method: 'POST',
            body,
            headers: {
                host: 'status.gredice.com',
                'content-length': String(body.length),
                'x-status-domain': domainSignature(key, body),
            },
        });
    Object.assign(process.env, {
        VERCEL_ENV: 'preview',
        STATUS_DOMAIN_SECRET: 'secret',
    });
    assert.equal((await POST(request())).status, 401);
    process.env.VERCEL_ENV = 'production';
    assert.equal((await POST(request('wrong'))).status, 401);
    const parity = `parity:${Date.now()}`;
    const retired = new Request(request(), {
        body: parity,
        headers: {
            host: 'status.gredice.com',
            'content-length': String(parity.length),
            'x-status-domain': domainSignature('secret', parity),
        },
    });
    assert.equal((await POST(retired)).status, 400);
});
