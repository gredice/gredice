import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { render } from 'react-email';
import AccountDeleteConfirmationEmailTemplate from '../emails/Account/delete-confirmation';
import { accountDeletionMessage } from '../emails/Account/deletionMessage';
import EmailVerifyEmailTemplate from '../emails/Account/email-verify';
import AccountInvitationEmailTemplate from '../emails/Account/invitation';
import ResetPasswordEmailTemplate from '../emails/Account/reset-password';
import WelcomeEmailTemplate from '../emails/Account/welcome';
import { assertHtmlIncludes, renderNonEmpty } from './renderEmail';

test('delete-confirmation names the garden, expiry and final profile removal', async () => {
    const message = accountDeletionMessage(
        {
            accountId: 'target-account',
            email: 'delete@example.test',
            accountLabel: '#1234abcd',
            gardenNames: ['Mali vrt'],
            hasOtherAccounts: false,
        },
        'test+token/=',
    );
    assert.equal(message.messageType, 'account');
    assert.equal(message.templateName, 'account-delete-confirmation');
    assert.deepEqual(message.metadata, { accountId: 'target-account' });
    const html = await renderNonEmpty(message.template);
    const text = await render(message.template, { plainText: true });
    const path = '/racun/brisanje#token=test%2Btoken%2F%3D';
    assertHtmlIncludes(html, path);
    assert.ok(text.includes(path));
    assert.doesNotMatch(html, /brisanje\?token=/);
    assertHtmlIncludes(html, 'delete@example.test');
    assertHtmlIncludes(html, 'Potvrda brisanja računa');
    assertHtmlIncludes(html, '72 sata');
    assertHtmlIncludes(html, '#1234abcd');
    assertHtmlIncludes(html, 'Mali vrt');
    assertHtmlIncludes(html, 'briše se i tvoj profil');
    assertHtmlIncludes(html, 'Pregledaj zahtjev za brisanje');
    assert.doesNotMatch(html, /Potvrda email adrese/);
});

test('delete-confirmation distinguishes remaining memberships and escapes garden names', async () => {
    const html = await renderNonEmpty(
        createElement(AccountDeleteConfirmationEmailTemplate, {
            confirmLink: 'https://example.test/racun/brisanje?token=test',
            email: 'member@example.test',
            accountLabel: '#1234abcd',
            gardenNames: ['Mali vrt', '<b>Drugi vrt</b>'],
            hasOtherAccounts: true,
        }),
    );
    assertHtmlIncludes(html, 'https://example.test/racun/brisanje?token=test');
    assertHtmlIncludes(html, 'Mali vrt');
    assertHtmlIncludes(html, '&lt;b&gt;Drugi vrt&lt;/b&gt;');
    assertHtmlIncludes(html, 'pristup drugim računima ostaju aktivni');
    assert.doesNotMatch(html, /briše se i tvoj profil/);
});

test('email-verify renders with the confirmation link', async () => {
    const confirmLink = 'https://example.test/email-verify';
    const html = await renderNonEmpty(
        createElement(EmailVerifyEmailTemplate, {
            confirmLink,
            email: 'verify@example.test',
        }),
    );

    assertHtmlIncludes(html, confirmLink);
    assertHtmlIncludes(html, 'verify@example.test');
});

test('invitation renders with the accept URL and inviter name', async () => {
    const acceptUrl = 'https://example.test/invitation';
    const invitedByName = 'Marta Test';
    const html = await renderNonEmpty(
        createElement(AccountInvitationEmailTemplate, {
            acceptUrl,
            email: 'invite@example.test',
            invitedByName,
        }),
    );

    assertHtmlIncludes(html, acceptUrl);
    assertHtmlIncludes(html, invitedByName);
});

test('reset-password renders with the confirmation link', async () => {
    const confirmLink = 'https://example.test/reset-password';
    const html = await renderNonEmpty(
        createElement(ResetPasswordEmailTemplate, {
            confirmLink,
            email: 'reset@example.test',
        }),
    );

    assertHtmlIncludes(html, confirmLink);
    assertHtmlIncludes(html, 'reset@example.test');
});

test('welcome renders with the call-to-action URL', async () => {
    const ctaUrl = 'https://example.test/welcome';
    const html = await renderNonEmpty(
        createElement(WelcomeEmailTemplate, {
            ctaUrl,
            email: 'welcome@example.test',
        }),
    );

    assertHtmlIncludes(html, ctaUrl);
    assertHtmlIncludes(html, 'welcome@example.test');
});
