'use client';

import { cx } from '@gredice/ui/utils';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
    AdminNavPanelProvider,
    type LoadKnowledgeNavigation,
} from './AdminNavPanelContext';
import { isAdminChromeHiddenPath } from './adminChromeVisibility';
import { DesktopNav } from './DesktopNav';
import { useDesktopNav } from './DesktopNavProvider';

export function AdminDesktopFrame({
    children,
    loadKnowledgeNavigationAction,
}: {
    children: ReactNode;
    loadKnowledgeNavigationAction?: LoadKnowledgeNavigation;
}) {
    const pathname = usePathname();
    const { isExpanded } = useDesktopNav();
    const showChrome = !isAdminChromeHiddenPath(pathname);

    return (
        <AdminNavPanelProvider load={loadKnowledgeNavigationAction}>
            <div
                className={cx(
                    'grid min-h-full grid-cols-1',
                    showChrome &&
                        'md:transition-[grid-template-columns] md:duration-300 md:ease-in-out motion-reduce:md:transition-none',
                    // The rail stays visible when the 16rem module panel closes.
                    showChrome &&
                        (isExpanded
                            ? 'md:grid-cols-[19.5rem_minmax(0,1fr)]'
                            : 'md:grid-cols-[3.5rem_minmax(0,1fr)]'),
                )}
                data-gredice-admin-frame
            >
                {showChrome ? <DesktopNav /> : null}
                <div className="min-w-0 md:p-4">
                    <div className="min-h-full" data-gredice-admin-content>
                        {children}
                    </div>
                </div>
            </div>
        </AdminNavPanelProvider>
    );
}
