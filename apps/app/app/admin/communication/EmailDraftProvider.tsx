'use client';

import { createContext, type ReactNode, useContext, useState } from 'react';
import type { submitEmailForm } from './inbox/actions';
import type { EmailFields } from './inbox/emailForm';
import { useEmailDraftGuard } from './inbox/useEmailDraftGuard';

const emptyDraft: EmailFields & { attachments: File[] } = {
    to: '',
    cc: '',
    bcc: '',
    subject: '',
    message: '',
    attachments: [],
};

function useDraftState() {
    const [draft, setDraft] = useState(emptyDraft);
    const [revision, setRevision] = useState(0);
    const [fileError, setFileError] = useState<string>();
    const [sending, setSending] = useState(false);
    const [result, setResult] =
        useState<Awaited<ReturnType<typeof submitEmailForm>>>();
    const hasDraft = Boolean(
        draft.to ||
            draft.cc ||
            draft.bcc ||
            draft.subject ||
            draft.message.trim() ||
            draft.attachments.length,
    );
    useEmailDraftGuard(hasDraft, true);
    function edit(fields: Partial<typeof emptyDraft>) {
        if (sending) return;
        if (result?.success || !result?.uncertain) setResult(undefined);
        setDraft((current) => ({ ...current, ...fields }));
    }
    function clear() {
        setDraft(emptyDraft);
        setFileError(undefined);
        setRevision((value) => value + 1);
        setResult(undefined);
    }
    return {
        draft,
        revision,
        fileError,
        setFileError,
        hasDraft,
        edit,
        clear,
        sending,
        setSending,
        result,
        setResult,
    };
}

const DraftContext = createContext<ReturnType<typeof useDraftState> | null>(
    null,
);

export function EmailDraftProvider({ children }: { children: ReactNode }) {
    return (
        <DraftContext.Provider value={useDraftState()}>
            {children}
        </DraftContext.Provider>
    );
}

export function useEmailDraft() {
    const value = useContext(DraftContext);
    if (!value) throw new Error('EmailDraftProvider is required');
    return value;
}

export function useHasEmailDraft() {
    return useContext(DraftContext)?.hasDraft ?? false;
}
