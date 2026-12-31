import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import type { ReactNode } from 'react';
import { DesktopNavProvider } from '../components/admin/navigation/DesktopNavProvider';
import { AdminDashboardHeaderFrame } from './AdminDashboardHeaderFrame';

/** The parts of the admin around a full page editor, with one menu link. */
export function EditorPageFrame({
    children,
    path,
}: {
    children: ReactNode;
    path: string;
}) {
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'editor',
                back() {},
                forward() {},
                refresh() {
                    window.dispatchEvent(new Event('record-refreshed'));
                },
                replace(url) {
                    document.documentElement.dataset.openedPage = url;
                },
                push() {},
                prefetch: async () => {},
            }}
        >
            <PathnameContext.Provider value={path}>
                <SearchParamsContext.Provider value={new URLSearchParams()}>
                    <DesktopNavProvider>
                        <AdminDashboardHeaderFrame>
                            <a href="/admin/inventory">Zalihe</a>
                            {children}
                        </AdminDashboardHeaderFrame>
                    </DesktopNavProvider>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
