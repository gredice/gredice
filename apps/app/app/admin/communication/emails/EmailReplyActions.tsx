'use client';

import { IconButton } from '@gredice/ui/IconButton';
import { Forward, Reply } from '@gredice/ui/icons';
import { useEmailDraft } from '../EmailDraftProvider';
import { MAX_SUBJECT_LENGTH } from '../inbox/emailForm';

export function EmailReplyActions({
    address,
    subject,
    text,
}: {
    address?: string;
    subject: string;
    text: string;
}) {
    const { compose, hasDraft, sending } = useEmailDraft();
    function start(prefix: 'Re' | 'Fwd', to = '') {
        const title = subject
            .toLowerCase()
            .startsWith(`${prefix.toLowerCase()}:`)
            ? subject
            : `${prefix}: ${subject}`;
        compose({ subject: title.slice(0, MAX_SUBJECT_LENGTH), to }, text);
    }
    return (
        <footer className="mt-2 flex justify-end gap-1">
            {address && (
                <IconButton
                    title="Odgovori"
                    size="sm"
                    disabled={sending || hasDraft}
                    onClick={() => start('Re', `${address},`)}
                >
                    <Reply className="size-4" />
                </IconButton>
            )}
            {text && (
                <IconButton
                    title="Proslijedi"
                    size="sm"
                    disabled={sending || hasDraft}
                    onClick={() => start('Fwd')}
                >
                    <Forward className="size-4" />
                </IconButton>
            )}
        </footer>
    );
}
