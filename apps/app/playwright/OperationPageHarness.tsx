import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { type ReactNode, useEffect, useState } from 'react';
import OperationDetailsPage from '../app/admin/operations/[operationId]/page';
import { KnownPages } from '../src/KnownPages';
import { AdminDashboardHeaderFrame } from './AdminDashboardHeaderFrame';

/** The real task page on made-up data; `operationPageMock.ts` has the tasks. */
export function OperationPageHarness({ taskId }: { taskId: number }) {
    const [content, setContent] = useState<ReactNode>(null);

    useEffect(() => {
        void OperationDetailsPage({
            params: Promise.resolve({ operationId: taskId.toString() }),
        }).then(setContent);
    }, [taskId]);

    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'operation-page',
                back() {},
                forward() {},
                refresh() {},
                push() {},
                replace() {},
                prefetch() {},
            }}
        >
            <PathnameContext.Provider value={KnownPages.Operation(taskId)}>
                <AdminDashboardHeaderFrame>{content}</AdminDashboardHeaderFrame>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
