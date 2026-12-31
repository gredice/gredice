'use client';

import { useUnsavedChangesGuard } from '../../../../components/shared/useUnsavedChangesGuard';
import { KnownPages } from '../../../../src/KnownPages';

export function isEmailPath(path: string) {
    return (
        path === KnownPages.CommunicationInbox ||
        path === KnownPages.CommunicationEmails ||
        path.startsWith(`${KnownPages.CommunicationEmails}/`)
    );
}

export function useEmailDraftGuard(hasDraft: boolean, keepWithinMail = false) {
    useUnsavedChangesGuard(hasDraft, {
        isSafePath: keepWithinMail ? isEmailPath : undefined,
        message:
            'Email nije poslan. Želite li napustiti stranicu i odbaciti poruku i priloge?',
    });
}
