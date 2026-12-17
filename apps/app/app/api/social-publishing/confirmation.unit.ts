import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mock, test } from 'node:test';

const receipts: unknown[] = [];
let earlyReceipt = true;
let lists = 0;
const writes = new Map<number, string>();
const checks: number[] = [];
const due = [
    {
        id: 1,
        provider: 'facebook',
        providerAccountKey: 'demo',
        destination: '123',
    },
    {
        id: 2,
        provider: 'facebook',
        providerAccountKey: 'disabled',
        destination: '456',
    },
    { id: 3 },
];

mock.module('@gredice/storage', {
    exports: {
        recordWhatsAppReceipt: async (receipt: unknown) => {
            if (earlyReceipt) return 'deferred';
            receipts.push(receipt);
            return 'applied';
        },
        listDueSocialConfirmations: async () => {
            lists++;
            return due;
        },
        listSocialAccounts: async () => [{ ...due[1], status: 'disabled' }],
        claimSocialConfirmation: async (post: { id: number }) =>
            post.id === 3 ? null : { post, attempts: 1 },
        finishSocialConfirmation: async (
            { post }: { post: { id: number } },
            result: { status: string },
        ) => {
            writes.set(post.id, result.status);
            return {
                status:
                    result.status === 'manual' ? 'submitted' : result.status,
            };
        },
    },
});
mock.module('../../../lib/revalidation/socialPublishing.ts', {
    exports: { revalidateSocialPublishing() {} },
});
mock.module('../../../src/social/providers/confirmation.ts', {
    exports: {
        checkSocialPublication: async (post: { id: number }) => {
            checks.push(post.id);
            return { status: 'published' };
        },
    },
});
const { POST: confirm } = await import('./confirm/route.ts');
const { GET, POST } = await import('./whatsapp/route.ts');

test('only an authorized check can read and settle claimed posts, disabled accounts stop and lost claims are skipped', async () => {
    process.env.SOCIAL_PUBLISHING_QUEUE_SECRET = 'fixture';
    const url = 'https://admin.test/confirm';
    assert.equal((await confirm(new Request(url))).status, 401);
    assert.equal(lists, 0);
    const result = await confirm(
        new Request(url, { headers: { authorization: 'Bearer fixture' } }),
    );
    assert.deepEqual(await result.json(), {
        success: true,
        published: 1,
        manual: 1,
        pending: 0,
        failed: 0,
        errors: 0,
    });
    assert.deepEqual(checks, [1]);
    assert.deepEqual(
        writes,
        new Map([
            [1, 'published'],
            [2, 'manual'],
        ]),
    );
});

test('WhatsApp verifies the subscription and raw signature before accepting delivery receipts only', async () => {
    const url = 'https://admin.test/whatsapp';
    process.env.SOCIAL_PROVIDER_WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'test-only';
    process.env.SOCIAL_PROVIDER_WHATSAPP_APP_SECRET = 'test-secret';
    const verify = (token: string) =>
        GET(
            new Request(
                url +
                    '?hub.mode=subscribe&hub.challenge=123&hub.verify_token=' +
                    token,
            ),
        );
    assert.equal((await verify('bad')).status, 403);
    assert.equal(await (await verify('test-only')).text(), '123');
    const body = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
            {
                changes: [
                    {
                        field: 'messages',
                        value: {
                            metadata: { phone_number_id: '123' },
                            statuses: ['sent', 'delivered', 'failed'].map(
                                (status) => ({
                                    id: 'wamid.test',
                                    status,
                                    recipient_id: '98765',
                                    timestamp: '1797547000',
                                }),
                            ),
                        },
                    },
                ],
            },
        ],
    });
    const signature =
        'sha256=' +
        createHmac('sha256', 'test-secret').update(body).digest('hex');
    const request = (payload: string) =>
        POST(
            new Request(url, {
                method: 'POST',
                headers: { 'x-hub-signature-256': signature },
                body: payload,
            }),
        );
    assert.equal((await request(`${body} `)).status, 403);
    assert.deepEqual(receipts, []);
    assert.equal((await request(body)).status, 503);
    earlyReceipt = false;
    assert.equal((await request(body)).status, 200);
    assert.deepEqual(
        receipts,
        [true, false].map((delivered) => ({
            id: 'wamid.test',
            phoneNumberId: '123',
            recipient: '98765',
            delivered,
            time: new Date(1797547000000),
        })),
    );
});
