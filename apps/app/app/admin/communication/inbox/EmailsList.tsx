import { getEmailMessages } from '@gredice/storage';
import { auth } from '../../../../lib/auth/auth';
import { EmailSendForm } from './EmailSendForm';
import { isEmailAddress } from './emailForm';

export async function EmailsList() {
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
        <EmailSendForm
            from={user.userName}
            recentRecipients={Array.from(recent).slice(0, 10)}
        />
    );
}
