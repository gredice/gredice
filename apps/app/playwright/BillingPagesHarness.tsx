import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { type ReactNode, useEffect, useState } from 'react';
import BillingDocumentPreviewsPage from '../app/admin/billing/previews/page';
import BillingReconciliationPage from '../app/admin/billing/reconciliation/page';
import EditInvoicePage from '../app/admin/invoices/[invoiceId]/edit/page';
import InvoicePage from '../app/admin/invoices/[invoiceId]/page';
import CreateInvoicePage from '../app/admin/invoices/create/page';
import ReceiptPage from '../app/admin/receipts/[receiptId]/page';
import TransactionPage from '../app/admin/transactions/[transactionId]/page';
import { KnownPages } from '../src/KnownPages';
import { AdminDashboardHeaderFrame } from './AdminDashboardHeaderFrame';

const searchParams = Promise.resolve({});

function invoice(id: number) {
    return {
        path: KnownPages.Invoice(id),
        load: () =>
            InvoicePage({
                params: Promise.resolve({ invoiceId: `${id}` }),
                searchParams,
            }),
    };
}

function invoiceEdit(id: number) {
    return {
        path: `${KnownPages.Invoice(id)}/edit`,
        load: () =>
            EditInvoicePage({
                params: Promise.resolve({ invoiceId: `${id}` }),
                searchParams,
            }),
    };
}

function receipt(id: number) {
    return {
        path: KnownPages.Receipt(id),
        load: () =>
            ReceiptPage({
                params: Promise.resolve({ receiptId: `${id}` }),
                searchParams,
            }),
    };
}

const pages = {
    invoiceCreate: {
        path: KnownPages.CreateInvoice,
        load: () => CreateInvoicePage(),
    },
    invoiceEdit: invoiceEdit(1),
    invoicePending: invoice(2),
    invoiceLocked: invoice(3),
    invoicePaid: invoice(4),
    invoiceWrongSum: invoice(5),
    invoiceWrongSumEdit: invoiceEdit(5),
    receiptPending: receipt(1),
    receiptConfirmed: receipt(2),
    transaction: {
        path: KnownPages.Transaction(5),
        load: () =>
            TransactionPage({
                params: Promise.resolve({ transactionId: '5' }),
                searchParams,
            }),
    },
    previews: {
        path: KnownPages.BillingPreviews,
        load: () => BillingDocumentPreviewsPage({ searchParams }),
    },
    reconciliation: {
        path: KnownPages.BillingReconciliation,
        load: () => BillingReconciliationPage({ searchParams }),
    },
};

/**
 * Real server pages on made-up data. Each page is a function that returns its
 * content, so the browser can run it once its data and actions are replaced.
 */
export function BillingPagesHarness({ page }: { page: keyof typeof pages }) {
    const [content, setContent] = useState<ReactNode>(null);
    const [pushed, setPushed] = useState('');
    const { load, path } = pages[page];

    useEffect(() => {
        void load().then(setContent);
    }, [load]);

    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'billing-pages',
                back() {},
                forward() {},
                refresh() {},
                replace() {},
                push: setPushed,
                prefetch: async () => {},
            }}
        >
            <PathnameContext.Provider value={path}>
                <AdminDashboardHeaderFrame>
                    <a href="/admin/inventory">Zalihe</a>
                    <output aria-label="Otvoreno">{pushed}</output>
                    {content}
                </AdminDashboardHeaderFrame>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
