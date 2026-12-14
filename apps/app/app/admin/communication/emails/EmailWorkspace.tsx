'use client';

import type { ReactNode } from 'react';
import { useEmailDraft } from '../EmailDraftProvider';

export function EmailWorkspace({
    children,
    composer,
}: {
    children: ReactNode;
    composer: ReactNode;
}) {
    const { mode } = useEmailDraft();
    return (
        <div className="@container/workspace relative min-w-0 h-[max(21rem,calc(100dvh-8rem))]">
            <div className="h-full" inert={mode === 'expanded'}>
                {children}
            </div>
            {composer}
        </div>
    );
}
