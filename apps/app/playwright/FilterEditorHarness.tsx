import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useState } from 'react';
import { SunflowersFilters } from '../app/admin/sunflowers/SunflowersFilters';
import { KnownPages } from '../src/KnownPages';

export function FilterEditorHarness({
    accounts = [],
    initial = '',
}: {
    accounts?: { value: string; label: string }[];
    initial?: string;
}) {
    const [params, setParams] = useState(new URLSearchParams(initial));
    const [visits, setVisits] = useState(0);
    // As on the server, supply labels only for the IDs in the committed URL.
    const ids = params.get('accountId')?.replace(/^!/, '').split(',');
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'filter-editor',
                back() {},
                forward() {},
                refresh() {},
                replace() {},
                push(url) {
                    window.history.pushState(null, '', url);
                    setVisits((count) => count + 1);
                    setParams(new URLSearchParams(window.location.search));
                },
                prefetch: async () => {},
            }}
        >
            <PathnameContext.Provider value={KnownPages.Sunflowers}>
                <SearchParamsContext.Provider value={params}>
                    <SunflowersFilters
                        users={[]}
                        accounts={accounts.filter(({ value }) =>
                            ids?.includes(value),
                        )}
                    />
                    <output data-testid="visits">{visits}</output>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
