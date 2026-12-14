'use client';

import { Button } from '@gredice/ui/Button';
import { Edit } from '@gredice/ui/icons';
import { lazy, Suspense, useEffect } from 'react';
import { useEmailDraft } from '../EmailDraftProvider';

const Form = lazy(async () => ({
    default: (await import('./EmailSendForm')).EmailSendForm,
}));

export function EmailComposer({
    initiallyOpen = false,
    ...props
}: {
    initiallyOpen?: boolean;
    from: string;
    recentRecipients?: string[];
}) {
    const { mode, setMode, draft, compose } = useEmailDraft();
    useEffect(() => {
        if (initiallyOpen) setMode('compact');
    }, [initiallyOpen, setMode]);
    if (mode === 'closed') return null;
    return (
        <>
            {mode === 'minimized' && (
                <Button
                    variant="outlined"
                    className="absolute right-2 bottom-2 z-20 max-w-[90%] bg-card shadow-lg"
                    startDecorator={<Edit className="size-4 shrink-0" />}
                    onClick={() => compose()}
                    title="Nastavi skicu"
                >
                    <span className="truncate">
                        {draft.subject || 'Nastavi skicu'}
                    </span>
                </Button>
            )}
            <Suspense
                fallback={
                    <div
                        role="status"
                        className="absolute right-2 bottom-2 rounded-lg border bg-card p-4"
                    >
                        Otvaranje poruke…
                    </div>
                }
            >
                <Form {...props} />
            </Suspense>
        </>
    );
}
