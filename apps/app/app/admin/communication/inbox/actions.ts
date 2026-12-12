'use server';

import { sendEmail } from '@gredice/email/acs';
import MarkdownEmailTemplate from '@gredice/transactional/emails/markdown';
import { revalidatePath } from 'next/cache';
import { auth } from '../../../../lib/auth/auth';
import { KnownPages } from '../../../../src/KnownPages';

export async function submitEmailForm(
    attachments: File[],
    _prevState: unknown,
    formData: FormData,
) {
    const { user } = await auth(['admin']);
    const to = formData.get('to');
    const subject = formData.get('subject');
    const message = formData.get('message');
    if (
        typeof to !== 'string' ||
        !to.trim() ||
        typeof subject !== 'string' ||
        !subject.trim() ||
        typeof message !== 'string'
    ) {
        return {
            success: false,
            error: 'Provjerite primatelja i naslov poruke.',
        };
    }
    try {
        const emailAttachments = await Promise.all(
            attachments.map(async (file) => {
                return {
                    name: file.name,
                    contentType: file.type,
                    content: await file.arrayBuffer(),
                };
            }),
        );

        await sendEmail({
            from: user.userName,
            to,
            subject,
            template: MarkdownEmailTemplate({
                content: message,
                previewText: subject,
            }),
            attachments: emailAttachments,
            templateName: 'admin-markdown',
            messageType: 'admin-manual',
            metadata: {
                form: 'communication-inbox',
            },
        });
    } catch {
        return {
            success: false,
            error: 'Slanje nije potvrđeno. Prije ponovnog slanja provjerite status poruke.',
        };
    }
    revalidatePath(KnownPages.CommunicationEmails);
    return {
        success: true,
    };
}
