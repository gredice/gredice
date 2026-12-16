import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../../app/api/internal/cron/publish-price-list/route';

test('repair requires cron authorization and a bounded cursor', async () => {
    const env = process.env;
    process.env = { ...env, VERCEL_ENV: 'preview' };
    const repair = async (cursor: string, token: string) =>
        (
            await POST(
                new Request(
                    `https://api.example.test/api/internal/cron/publish-price-list?before=${encodeURIComponent(cursor)}`,
                    {
                        method: 'POST',
                        headers: { authorization: `Bearer ${token}` },
                    },
                ),
            )
        ).status;
    try {
        delete process.env.CRON_SECRET;
        assert.equal(await repair('42', 'undefined'), 401);
        process.env.CRON_SECRET = 'test-only';
        assert.equal(await repair('42', 'wrong'), 401);
        for (const cursor of [
            '',
            '0',
            '-1',
            '1e3',
            '1/2',
            '2147483648',
            `${'0'.repeat(100)}42`,
        ])
            assert.equal(await repair(cursor, 'test-only'), 400);
        assert.equal(await repair('42', 'test-only'), 500);
    } finally {
        process.env = env;
    }
});
