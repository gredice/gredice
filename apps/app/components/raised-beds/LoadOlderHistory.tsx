import Link from 'next/link';

import type { raisedBedNavigation } from './raisedBedNavigation';

export type RaisedBedHistory = ReturnType<
    typeof raisedBedNavigation
>['history'];

export function LoadOlderHistory({
    history,
    total,
}: {
    history?: RaisedBedHistory;
    total: number;
}) {
    if (!history || total <= history.limit) return null;
    return (
        <Link
            href={history.olderHref}
            scroll={false}
            prefetch={false}
            className="block border-t p-3 text-center text-sm font-medium hover:bg-muted"
        >
            Učitaj starije
        </Link>
    );
}
