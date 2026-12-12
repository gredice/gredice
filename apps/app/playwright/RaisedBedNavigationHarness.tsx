import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useState } from 'react';
import { RaisedBedSections } from '../app/admin/raised-beds/[raisedBedId]/RaisedBedSections';
import { RaisedBedsFilters } from '../app/admin/raised-beds/RaisedBedsFilters';
import { LoadOlderHistory } from '../components/raised-beds/LoadOlderHistory';
import {
    bedListQuery,
    raisedBedNavigation,
} from '../components/raised-beds/raisedBedNavigation';
import { KnownPages } from '../src/KnownPages';

export function RaisedBedNavigationHarness({
    list = false,
    query = '',
}: {
    list?: boolean;
    query?: string;
}) {
    const [params, setParams] = useState(new URLSearchParams(query));
    const { section, history } = raisedBedNavigation(
        42,
        Object.fromEntries(params),
        true,
    );
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'raised-bed-navigation',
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
                value={list ? KnownPages.RaisedBeds : KnownPages.RaisedBed(42)}
            >
                <SearchParamsContext.Provider value={params}>
                    {list ? (
                        <RaisedBedsFilters />
                    ) : (
                        <>
                            <RaisedBedSections
                                list={bedListQuery(Object.fromEntries(params))}
                                active={section}
                                raisedBedId={42}
                                showAccountHistory
                            />
                            {section !== 'fields' && (
                                <LoadOlderHistory
                                    history={history}
                                    total={41}
                                />
                            )}
                        </>
                    )}
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
