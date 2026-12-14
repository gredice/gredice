import assert from 'node:assert/strict';
import test from 'node:test';
import {
    createEmailMessageLog,
    emailMessages,
    getEmailMessage,
    getEmailMessageByTemplateAndMetadata,
    getEmailMessageIdByProviderId,
    getEmailMessages,
    normalizeEmailSearch,
} from '@gredice/storage';
import { createTestDb } from './testDb';

test('getEmailMessageByTemplateAndMetadata filters active billing delivery logs', async () => {
    createTestDb();
    const deliveryKey = 'billing-documents:invoice:42';

    await createEmailMessageLog({
        fromAddress: 'suncokret@obavijesti.gredice.com',
        subject: 'Gredice - dokumenti narudžbe',
        templateName: 'commerce-billing-documents',
        messageType: 'commerce',
        recipients: { to: [{ address: 'kupac@example.test' }] },
        metadata: { billingDeliveryKey: deliveryKey },
        status: 'failed',
    });

    assert.equal(
        await getEmailMessageByTemplateAndMetadata({
            metadataKey: 'billingDeliveryKey',
            metadataValue: deliveryKey,
            statuses: ['queued', 'sending', 'sent'],
            templateName: 'commerce-billing-documents',
        }),
        undefined,
    );

    const sent = await createEmailMessageLog({
        fromAddress: 'suncokret@obavijesti.gredice.com',
        subject: 'Gredice - dokumenti narudžbe',
        templateName: 'commerce-billing-documents',
        messageType: 'commerce',
        recipients: { to: [{ address: 'kupac@example.test' }] },
        metadata: { billingDeliveryKey: deliveryKey },
        status: 'sent',
    });

    const found = await getEmailMessageByTemplateAndMetadata({
        metadataKey: 'billingDeliveryKey',
        metadataValue: deliveryKey,
        statuses: ['queued', 'sending', 'sent'],
        templateName: 'commerce-billing-documents',
    });

    assert.equal(found?.id, sent.id);
});

test('email list searches literal text in outgoing subjects, senders and recipient values', async () => {
    createTestDb();
    const match = await createEmailMessageLog({
        fromAddress: 'admin-search@example.test',
        subject: 'List-search 25%_\\popust',
        recipients: {
            to: [
                {
                    address: 'primary-search@example.test',
                    displayName: 'Ana Test',
                },
            ],
            cc: [{ address: 'copy-search@example.test' }],
            bcc: [
                {
                    address: 'blind-search@example.test',
                    displayName: 'Ivana Test',
                },
            ],
            replyTo: [{ address: 'reply-search@example.test' }],
        },
        metadata: { message: 'secret-search' },
        textBody: 'secret-search',
        htmlBody: '<p>secret-search</p>',
        attachments: [{ name: 'popust.pdf', contentType: 'application/pdf' }],
        providerMessageId: 'search-provider-id',
    });

    await createEmailMessageLog({
        fromAddress: 'other-search@example.test',
        subject: 'List-search 25XXpopust',
        recipients: { to: [{ address: 'other-search@example.test' }] },
    });

    for (const q of [
        '  LIST-search 25%_\\popust ',
        'admin-search',
        'PRIMARY-search',
        'copy-search',
        'blind-search',
        'ivana test',
    ]) {
        const rows = await getEmailMessages({ q });
        assert.deepEqual(
            rows.map((row) => row.id),
            [match.id],
            q,
        );
        assert.equal(rows[0].attachmentCount, 1);
        for (const key of [
            'attachments',
            'metadata',
            'textBody',
            'htmlBody',
            'providerMessageId',
        ]) {
            assert.equal(key in rows[0], false);
        }
    }
    for (const q of ['reply-search', 'secret-search', 'displayName']) {
        assert.ok(
            !(await getEmailMessages({ q })).some((row) => row.id === match.id),
            q,
        );
    }
    assert.equal((await getEmailMessage(match.id))?.textBody, 'secret-search');
    assert.equal(
        await getEmailMessageIdByProviderId('search-provider-id'),
        match.id,
    );
    assert.equal(
        await getEmailMessageIdByProviderId('missing-search-id'),
        undefined,
    );
    assert.equal(
        normalizeEmailSearch(`  \0  ${'x'.repeat(140)}`),
        'x'.repeat(120),
    );
});

test('email list filters before stable pagination and excludes Slack notifications', async () => {
    const db = createTestDb();
    const message = {
        createdAt: new Date('2026-04-04T00:00:00Z'),
        fromAddress: 'sender@example.test',
        recipients: { to: [{ address: 'user@example.test' }] },
        subject: 'fixture-list-views',
    };
    const [manual, failed, bounced] = await db
        .insert(emailMessages)
        .values([
            { ...message, messageType: 'admin-manual', status: 'sent' },
            { ...message, status: 'failed' },
            {
                ...message,
                status: 'bounced',
                attachments: [
                    { name: 'a.pdf', contentType: 'application/pdf' },
                    { name: 'b.pdf', contentType: 'application/pdf' },
                ],
            },
            {
                ...message,
                provider: 'slack',
                providerMessageId: 'slack-search-id',
                status: 'failed',
            },
        ])
        .returning({ id: emailMessages.id });

    async function ids(filters: Parameters<typeof getEmailMessages>[0]) {
        return (await getEmailMessages({ q: message.subject, ...filters })).map(
            (row) => row.id,
        );
    }

    assert.deepEqual(await ids({ status: '', view: '' }), [
        bounced.id,
        failed.id,
        manual.id,
    ]);
    assert.deepEqual(await ids({ view: 'manual', limit: 1 }), [manual.id]);
    assert.deepEqual(await ids({ view: 'issues' }), [bounced.id, failed.id]);
    assert.deepEqual(await ids({ view: 'issues', limit: 1, offset: 1 }), [
        failed.id,
    ]);
    assert.deepEqual(await ids({ view: 'issues', status: 'bounced' }), [
        bounced.id,
    ]);
    assert.deepEqual(await ids({ view: 'manual', status: 'failed' }), []);
    assert.deepEqual(await ids({ view: 'attachments' }), [bounced.id]);
    assert.deepEqual(await ids({ view: ['issues', 'attachments'] }), [
        bounced.id,
    ]);
    assert.deepEqual(await ids({ view: ['manual', 'attachments'] }), []);
    assert.deepEqual(await ids({ view: 'issues', beforeId: bounced.id }), [
        failed.id,
    ]);
    assert.deepEqual(await ids({ beforeId: failed.id }), [manual.id]);
    assert.deepEqual(await ids({ id: manual.id, status: 'failed' }), []);
    assert.deepEqual(await ids({ beforeId: manual.id }), []);
    assert.equal(
        await getEmailMessageIdByProviderId('slack-search-id'),
        undefined,
    );
});
