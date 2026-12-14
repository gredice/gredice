'use server';

import MarkdownEmailTemplate from '@gredice/transactional/emails/markdown';
import { render } from 'react-email';
import { auth } from '../../../../lib/auth/auth';
import { emailPreviewDocument } from '../emails/emailPreviewDocument';
import { MAX_MESSAGE_BYTES, MAX_SUBJECT_LENGTH } from './emailForm';

export async function previewEmail(message: string, subject: string) {
    await auth(['admin']);
    if (
        typeof message !== 'string' ||
        typeof subject !== 'string' ||
        subject.length > MAX_SUBJECT_LENGTH ||
        new TextEncoder().encode(message).length > MAX_MESSAGE_BYTES
    )
        return null;
    const html = await render(
        MarkdownEmailTemplate({
            content: message,
            previewText: subject.trim(),
        }),
    );
    return emailPreviewDocument(html);
}
