import type { AdminFinanceKind } from '@gredice/storage';
import {
    type ListSearchParams,
    listHref,
    listPage,
    listValue,
} from '../../../lib/utils/listQuery';
import { KnownPages } from '../../../src/KnownPages';

export const financeLists = {
    'shopping-carts': {
        path: KnownPages.ShoppingCarts,
        label: 'Košarice',
        date: 'Ažurirano',
        statuses: { new: 'Nova', paid: 'Plaćena' },
    },
    transactions: {
        path: KnownPages.Transactions,
        label: 'Transakcije',
        date: 'Kreirano',
        statuses: {
            completed: 'Dovršena',
            pending: 'Na čekanju',
            failed: 'Neuspješna',
            refunded: 'Vraćen iznos',
            'without-invoice': 'Bez ponude',
            'with-invoice': 'S ponudom',
        },
    },
    invoices: {
        path: KnownPages.Invoices,
        label: 'Ponude',
        date: 'Izdano',
        statuses: {
            draft: 'Nacrt',
            pending: 'Na čekanju',
            sent: 'Poslana',
            paid: 'Plaćena',
            overdue: 'Dospjela',
            cancelled: 'Otkazana',
        },
    },
    receipts: {
        path: KnownPages.Receipts,
        label: 'Fiskalni računi',
        date: 'Izdano',
        statuses: {
            pending: 'Na čekanju',
            sent: 'Poslano',
            failed: 'Neuspješno',
            confirmed: 'Potvrđeno',
        },
    },
};

export function financeStatus(kind: AdminFinanceKind, status: string) {
    const labels: Record<string, string> = financeLists[kind].statuses;
    return labels[status] ?? status;
}

export function financeQuery(params: ListSearchParams) {
    return {
        q: listValue(params.q).trim(),
        page: listPage(params),
        status: listValue(params.status),
        from: listValue(params.from),
    };
}

export function financeOrigin(params: ListSearchParams) {
    const source = listValue(params.list);
    return source === 'shopping-carts' ||
        source === 'transactions' ||
        source === 'invoices' ||
        source === 'receipts'
        ? source
        : undefined;
}

// Forward only recognized list keys through linked offers, receipts and reconciliation.
export function financeListContext(params: ListSearchParams) {
    const list = financeOrigin(params);
    return list ? { ...financeQuery(params), list } : undefined;
}

export function financeReturnLink(
    params: ListSearchParams,
    fallback?: AdminFinanceKind,
) {
    const kind = financeOrigin(params) ?? fallback;
    if (!kind) return null;
    const origin = financeLists[kind];
    return {
        href: listHref(origin.path, financeQuery(params)),
        label: origin.label,
    };
}
