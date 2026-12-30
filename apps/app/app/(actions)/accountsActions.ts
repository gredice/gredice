'use server';

import { sendEmail } from '@gredice/email/acs';
import { getAccountDeletionDetails } from '@gredice/storage';
import { accountDeletionMessage } from '@gredice/transactional/emails/Account/deletionMessage';
import { auth, createJwt } from '../../lib/auth/auth';

export async function sendDeleteAccountEmail(accountId: string) {
    await auth(['admin']);
    const details = await getAccountDeletionDetails(accountId);
    if (!details)
        return {
            error: 'Račun nema korisnika kojem možemo poslati poveznicu.',
        };
    if ('error' in details) return { error: details.error };

    const token = await createJwt({ sub: details.userId, accountId }, '72h');
    await sendEmail(accountDeletionMessage(details, token));
    return { error: null };
}
