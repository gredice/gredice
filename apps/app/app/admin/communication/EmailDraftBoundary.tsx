'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { EmailDraftProvider } from './EmailDraftProvider';
import { isEmailPath } from './inbox/useEmailDraftGuard';

export function EmailDraftBoundary({ children }: { children: ReactNode }) {
    // Drop private text and files when leaving the mail screens.
    const path = usePathname();
    if (!isEmailPath(path)) return children;
    return (
        <EmailDraftProvider>
            <div className="ph-no-capture ph-mask min-w-0">{children}</div>
        </EmailDraftProvider>
    );
}
