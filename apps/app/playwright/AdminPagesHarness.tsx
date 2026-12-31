import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { type ReactNode, useEffect, useState } from 'react';
import HarvestTraceDetailsPage from '../app/admin/harvest-traces/[traceId]/page';
import EditOutletOfferPage from '../app/admin/outlet/[offerId]/edit/page';
import OutletOfferPage from '../app/admin/outlet/[offerId]/page';
import CreateOutletOfferPage from '../app/admin/outlet/create/page';
import { KnownPages } from '../src/KnownPages';
import { AdminDashboardHeaderFrame } from './AdminDashboardHeaderFrame';

const offerParams = { params: Promise.resolve({ offerId: '7' }) };
const traceParams = { params: Promise.resolve({ traceId: '7' }) };

const pages = {
    outletCreate: {
        path: KnownPages.OutletCreate,
        load: () => CreateOutletOfferPage(),
    },
    outletEdit: {
        path: KnownPages.OutletOfferEdit(7),
        load: () => EditOutletOfferPage(offerParams),
    },
    outletOffer: {
        path: KnownPages.OutletOffer(7),
        load: () => OutletOfferPage(offerParams),
    },
    harvestTrace: {
        path: KnownPages.HarvestTrace(7),
        load: () => HarvestTraceDetailsPage(traceParams),
    },
};

/**
 * Real server pages on made-up data. Each page is a function that returns its
 * content, so the browser can run it once its data and actions are replaced.
 */
export function AdminPagesHarness({ page }: { page: keyof typeof pages }) {
    const [content, setContent] = useState<ReactNode>(null);
    const { load, path } = pages[page];

    useEffect(() => {
        void load().then(setContent);
    }, [load]);

    return (
        <PathnameContext.Provider value={path}>
            <AdminDashboardHeaderFrame>
                <a href="/admin/inventory">Zalihe</a>
                {content}
            </AdminDashboardHeaderFrame>
        </PathnameContext.Provider>
    );
}
