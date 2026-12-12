import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useState } from 'react';
import { OperationsFilters } from '../app/admin/operations/OperationsFilters';
import { MemberListTools } from '../app/admin/users/MemberListTools';
import { memberQuery } from '../lib/utils/recordSearch';
import { KnownPages } from '../src/KnownPages';

export function AdminFiltersHarness({
    accounts = false,
    operations = false,
}: {
    accounts?: boolean;
    operations?: boolean;
}) {
    const [params, setParams] = useState(
        new URLSearchParams('q=test&page=5&from=last-90-days'),
    );
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'admin-filters',
                back() {},
                forward() {},
                refresh() {},
                replace() {},
                push(url) {
                    window.history.pushState(null, '', url);
                    setParams(new URLSearchParams(window.location.search));
                },
                prefetch: async () => {},
            }}
        >
            <PathnameContext.Provider
                value={
                    operations
                        ? KnownPages.Operations
                        : accounts
                          ? KnownPages.Accounts
                          : KnownPages.Users
                }
            >
                <SearchParamsContext.Provider value={params}>
                    {operations ? (
                        <OperationsFilters
                            resultCount={2}
                            operationOptions={[
                                { value: '42', label: 'Zalijevanje' },
                                { value: '7', label: 'Plijevljenje' },
                            ]}
                        />
                    ) : (
                        <MemberListTools
                            accounts={accounts}
                            query={memberQuery(Object.fromEntries(params))}
                            visible={accounts ? 0 : 2}
                            matches={2}
                        />
                    )}
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
