'use server';

import {
    isEmailProviderSubmissionRejectedError,
    isEmailProviderTerminalFailureError,
    sendEmail,
} from '@gredice/email/acs';
import { getEmailMessageIdByProviderId } from '@gredice/storage';
import MarkdownEmailTemplate from '@gredice/transactional/emails/markdown';
import { revalidatePath } from 'next/cache';
import { auth } from '../../../../lib/auth/auth';
import { KnownPages } from '../../../../src/KnownPages';
import {
    isEmailAddress,
    parseRecipients,
    validateAttachments,
    validateEmailForm,
} from './emailForm';

function sendErrorMessage(error: unknown) {
    if (isEmailProviderSubmissionRejectedError(error)) {
        return error.retryable
            ? 'Dosegnuto je ograničenje slanja. Pokušajte kasnije.'
            : 'Usluga je odbila slanje. Provjerite adresu pošiljatelja, primatelje i priloge.';
    }
    if (isEmailProviderTerminalFailureError(error))
        return 'Slanje nije uspjelo. Provjerite detalje u poslanim emailovima.';
    return 'Slanje nije potvrđeno. Prije ponovnog slanja provjerite status poruke.';
}

export async function submitEmailForm(
    attachments: File[],
    _prevState: unknown,
    formData: FormData,
): Promise<
    | { success: true; emailId?: number }
    | { success: false; error: string; uncertain?: boolean }
> {
    const { user } = await auth(['admin']);
    if (!isEmailAddress(user.userName))
        return {
            success: false,
            error: 'Provjerite email adresu pošiljatelja u svom profilu.',
        };
    const to = formData.get('to');
    const cc = formData.get('cc') ?? '';
    const bcc = formData.get('bcc') ?? '';
    const subject = formData.get('subject');
    const message = formData.get('message');
    if (
        typeof to !== 'string' ||
        typeof cc !== 'string' ||
        typeof bcc !== 'string' ||
        typeof subject !== 'string' ||
        typeof message !== 'string'
    ) {
        return {
            success: false,
            error: 'Provjerite primatelje, naslov i tekst poruke.',
        };
    }
    const error =
        validateEmailForm({ to, cc, bcc, subject, message })?.error ??
        validateAttachments(attachments);
    if (error) return { success: false, error };

    let providerId: string;
    try {
        const emailAttachments = await Promise.all(
            attachments.map(async (file) => ({
                name: file.name,
                contentType: file.type,
                content: await file.arrayBuffer(),
            })),
        );
        const response = await sendEmail({
            from: user.userName,
            to: parseRecipients(to),
            cc: parseRecipients(cc),
            bcc: parseRecipients(bcc),
            subject: subject.trim(),
            template: MarkdownEmailTemplate({
                content: message,
                previewText: subject.trim(),
            }),
            attachments: emailAttachments,
            templateName: 'admin-markdown',
            messageType: 'admin-manual',
            metadata: {
                form: 'communication-inbox',
            },
            // Disable implicit provider retries on an ambiguous submission.
            operationId: crypto.randomUUID(),
        });
        providerId = response.id;
    } catch (error) {
        return {
            success: false,
            error: sendErrorMessage(error),
            uncertain:
                !isEmailProviderSubmissionRejectedError(error) &&
                !isEmailProviderTerminalFailureError(error),
        };
    } finally {
        // Refresh failed and pending entries too. Cache errors must not
        // change the provider result or encourage a duplicate send.
        try {
            revalidatePath(KnownPages.CommunicationEmails);
        } catch {
            console.warn('Could not refresh the admin email list.');
        }
    }

    // A missing log link must never turn a confirmed send into a retry.
    const emailId = await getEmailMessageIdByProviderId(providerId).catch(
        () => undefined,
    );
    return { success: true, emailId };
}
