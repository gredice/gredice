import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { SendEmailParams } from '@gredice/email/acs';
import {
    composeMessage,
    MAX_ATTACHMENT_BYTES,
    MAX_RECIPIENTS,
    validateAttachments,
    validateEmailForm,
} from './emailForm';

const acs = await import('@gredice/email/acs');
const sender = 'admin@example.com';
let userName = sender;
let authorized = true;
let sendError: Error | undefined;
let lookupFails = false;
let refreshFails = false;
const sent: SendEmailParams[] = [];
const calls: string[] = [];

mock.module('../../../../lib/auth/auth.ts', {
    exports: {
        auth: async (roles: string[]) => {
            calls.push('auth');
            assert.deepEqual(roles, ['admin']);
            if (!authorized) throw new Error('Unauthorized');
            return { user: { userName } };
        },
    },
});
mock.module('@gredice/email/acs', {
    exports: {
        ...acs,
        sendEmail: async (input: SendEmailParams) => {
            sent.push(input);
            calls.push('send');
            if (sendError) throw sendError;
            return { id: 'provider-id' };
        },
    },
});
mock.module('@gredice/transactional/emails/markdown', {
    exports: { default: (props: unknown) => props },
});
mock.module('@gredice/storage', {
    exports: {
        getEmailMessageIdByProviderId: async (id: string) => {
            calls.push(id);
            if (lookupFails) throw new Error('Unavailable');
            return 42;
        },
    },
});
mock.module('next/cache', {
    exports: {
        revalidatePath: (path: string) => {
            calls.push(path);
            if (refreshFails) throw new Error('Unavailable');
        },
    },
});

const { submitEmailForm } = await import('./actions.ts');
const fields = {
    to: 'recipient@example.org',
    cc: '',
    bcc: '',
    subject: ' Predmet ',
    message: '**Poruka**',
};
function form() {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
}

function attachment(size: number) {
    return new File([new Uint8Array(size)], 'prilog.txt', {
        type: 'text/plain',
    });
}

test.beforeEach(() => {
    userName = sender;
    authorized = true;
    sendError = undefined;
    lookupFails = false;
    refreshFails = false;
    sent.length = 0;
    calls.length = 0;
});

test('authorization precedes any validation, delivery or log lookup', async () => {
    authorized = false;
    await assert.rejects(
        submitEmailForm([], null, new FormData()),
        /Unauthorized/,
    );
    assert.deepEqual(calls, ['auth']);
});

test('recipient fields reject invalid and duplicate addresses across visibility levels', () => {
    for (const cc of [
        'a@',
        'a@-example.com',
        'a@b..com',
        'a..b@example.com',
        'a@b@c.com',
        'a@b.com\r\nBcc: other@example.org',
        'a@b.com; A@b.com',
        'RECIPIENT@example.org',
    ]) {
        assert.equal(validateEmailForm({ ...fields, cc })?.field, 'cc', cc);
    }
    const addresses = Array.from(
        { length: MAX_RECIPIENTS },
        (_, i) => `user${i}@test.org`,
    );
    const to = addresses.join('; ');
    assert.equal(validateEmailForm({ ...fields, to }), undefined);
    assert.equal(
        validateEmailForm({ ...fields, to, bcc: fields.to })?.field,
        'bcc',
    );
});

test('subject and body limits account for multi-byte content', () => {
    assert.equal(
        validateEmailForm({ ...fields, subject: 'a'.repeat(256) })?.field,
        'subject',
    );
    assert.equal(
        validateEmailForm({ ...fields, message: 'č'.repeat(65536) }),
        undefined,
    );
    assert.equal(
        validateEmailForm({ ...fields, message: 'č'.repeat(65537) })?.field,
        'message',
    );
    assert.equal(
        validateEmailForm({ ...fields, message: 'a\0b' })?.field,
        'message',
    );
});

test('invalid fields and attachments never reach the provider', async () => {
    for (const [key, value] of Object.entries({
        to: ', ; ',
        cc: 'invalid',
        bcc: fields.to,
        subject: 'Hi\r\nCc: a@b.com',
        message: '\n ',
    })) {
        const data = form();
        data.set(key, value);
        assert.equal((await submitEmailForm([], null, data)).success, false);
    }
    const data = form();
    data.set('subject', attachment(1));
    assert.equal((await submitEmailForm([], null, data)).success, false);
    assert.equal(
        validateAttachments([attachment(MAX_ATTACHMENT_BYTES)]),
        undefined,
    );
    for (const files of [
        [attachment(MAX_ATTACHMENT_BYTES), attachment(1)],
        [attachment(0)],
        [new File(['test'], 'bad\r\nname', { type: 'text/plain' })],
        [new File(['test'], 'unknown')],
    ]) {
        assert.equal(
            (await submitEmailForm(files, null, form())).success,
            false,
        );
    }
    userName = 'invalid';
    assert.equal((await submitEmailForm([], null, form())).success, false);
    assert.equal(sent.length, 0);
    assert.ok(calls.every((call) => call === 'auth'));
});

test('one submission keeps To, Cc and Bcc separate and ignores a forged sender', async () => {
    const data = form();
    data.set(
        'to',
        ' ana+vrt@example.com; iva@example.org,\r\n marko@test.org ',
    );
    data.set('cc', 'cc@example.org');
    data.set('bcc', 'a@test.org\nb@test.org');
    data.set('from', 'spoofed@example.org');
    const file = attachment(128);
    assert.deepEqual(await submitEmailForm([file], null, data), {
        success: true,
        emailId: 42,
    });
    assert.deepEqual(calls, [
        'auth',
        'send',
        '/admin/communication/emails',
        'provider-id',
    ]);
    const [submission] = sent;
    assert.equal(submission.from, sender);
    assert.deepEqual(submission.to, [
        'ana+vrt@example.com',
        'iva@example.org',
        'marko@test.org',
    ]);
    assert.deepEqual(submission.cc, ['cc@example.org']);
    assert.deepEqual(submission.bcc, ['a@test.org', 'b@test.org']);
    assert.equal(submission.subject, 'Predmet');
    assert.deepEqual(submission.template, {
        content: fields.message,
        previewText: 'Predmet',
    });
    assert.deepEqual(submission.attachments, [
        {
            name: file.name,
            contentType: file.type,
            content: await file.arrayBuffer(),
        },
    ]);
    assert.equal(submission.templateName, 'admin-markdown');
    assert.equal(submission.messageType, 'admin-manual');
    assert.deepEqual(submission.metadata, { form: 'communication-inbox' });
    assert.match(submission.operationId ?? '', /^[a-f0-9-]{36}$/);
});

test('ambiguous and rejected sends return safe feedback without retries', async () => {
    sendError = new Error('sensitive provider details');
    const uncertain = await submitEmailForm([], null, form());
    assert.ok(!uncertain.success);
    assert.equal(uncertain.uncertain, true);
    assert.match(uncertain.error, /Prije ponovnog slanja/);
    assert.doesNotMatch(uncertain.error, /sensitive/);
    assert.deepEqual(calls, ['auth', 'send', '/admin/communication/emails']);
    sendError = new acs.EmailProviderSubmissionRejectedError(429);
    const rejected = await submitEmailForm([], null, form());
    assert.ok(!rejected.success);
    assert.equal(rejected.uncertain, false);
    assert.match(rejected.error, /ograničenje/);
    assert.equal(sent.length, 2);
    assert.notEqual(sent[0].operationId, sent[1].operationId);
});

test('a cache or log failure cannot turn a confirmed send into a failed draft', async (context) => {
    const warning = context.mock.method(console, 'warn', () => {});
    refreshFails = true;
    lookupFails = true;
    const result = await submitEmailForm([], null, form());
    assert.ok(result.success);
    assert.equal(result.emailId, undefined);
    assert.equal(warning.mock.callCount(), 1);
    assert.equal(sent.length, 1);
});

test('quoted history cannot introduce Markdown links or markup and can be removed with the signature', () => {
    const composed = composeMessage(
        'Pozdrav',
        sender,
        '<img>\r\n[tekst](https://example.org)',
    );
    assert.ok(composed.includes('Tim Gredice  \nadmin@example.com'));
    assert.ok(
        composed.includes(
            '> \\<img\\>\n> \\[tekst\\]\\(https://example\\.org\\)',
        ),
    );
    assert.equal(composeMessage('Pozdrav', '', ''), 'Pozdrav');
});
