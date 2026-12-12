'use client';

import { useLinkStatus } from 'next/link';

export function AdminLinkPending() {
    const { pending } = useLinkStatus();
    return pending ? (
        <span
            role="status"
            className="pointer-events-none absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-primary motion-safe:animate-pulse"
        >
            <span className="sr-only">Učitavanje stranice…</span>
        </span>
    ) : null;
}
