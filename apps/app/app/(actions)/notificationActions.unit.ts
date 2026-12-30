import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

process.env.TZ = 'UTC';

const sent: { timestamp: Date }[] = [];

mock.module('@gredice/storage', {
    namedExports: {
        createNotification: async (notification: { timestamp: Date }) => {
            sent.push(notification);
        },
    },
});
mock.module('next/cache', { namedExports: { revalidatePath: () => {} } });
mock.module('../../lib/auth/auth.ts', {
    namedExports: { auth: async () => {} },
});

const { createNotificationAction } = await import('./notificationActions.ts');

function notificationForm(timestamp: string) {
    const data = new FormData();
    data.set('header', 'Sezona');
    data.set('content', 'Sadimo rajčice');
    data.set('accountId', 'account-test');
    data.set('timestamp', timestamp);
    return data;
}

test.beforeEach(() => {
    sent.length = 0;
});

test('a notification gets the exact moment the form sent', async () => {
    assert.deepEqual(
        await createNotificationAction(
            null,
            notificationForm('2026-12-28T07:00:00.000Z'),
        ),
        { success: true },
    );
    assert.equal(sent[0].timestamp.toISOString(), '2026-12-28T07:00:00.000Z');
});

test('a notification without a date gets the current moment', async () => {
    const before = Date.now();
    await createNotificationAction(null, notificationForm(''));
    assert.ok(sent[0].timestamp.getTime() >= before);
});

test('a time without a zone is refused with a message and nothing is sent', async () => {
    const result = await createNotificationAction(
        null,
        notificationForm('2026-12-28T08:00'),
    );
    assert.deepEqual(result, {
        success: false,
        message:
            'Datum obavijesti: vrijeme nije ispravno. Osvježi stranicu i pokušaj ponovno.',
    });
    assert.deepEqual(sent, []);
});
