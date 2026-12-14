import { getEmailMessages } from '@gredice/storage';
import { auth } from '../../../../lib/auth/auth';
import { EmailComposer } from './EmailComposer';
import { isEmailAddress } from './emailForm';

export async function EmailComposerLoader({ compose }: { compose: boolean }) {
    const { user } = await auth(['admin']);
    const messages = await getEmailMessages({
        view: 'manual',
        status: 'sent',
        limit: 30,
    });
    // Only offer the signed-in sender's own visible recipients. Bcc and Cc
    // must never become public recipients through suggestions.
    const recent = new Set<string>();
    for (const message of messages) {
        if (message.fromAddress !== user.userName) continue;
        for (const { address } of message.recipients.to) {
            if (isEmailAddress(address)) recent.add(address);
        }
    }
    return (
        <EmailComposer
            initiallyOpen={compose}
            from={user.userName}
            recentRecipients={Array.from(recent).slice(0, 10)}
        />
    );
}
