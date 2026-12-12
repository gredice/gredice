'use client';

import { useState } from 'react';

// Native history keeps search and grouping on Back without a server round trip per keystroke.
export function useBedFilters(initialFilters: Record<string, string>) {
    const [filters, setFilters] = useState(initialFilters);
    function change(key: string, value: string) {
        const next = { ...filters };
        if (value) next[key] = value;
        else delete next[key];
        setFilters(next);
        const params = new URLSearchParams(next).toString();
        window.history.replaceState(
            null,
            '',
            window.location.pathname + (params ? `?${params}` : ''),
        );
    }
    return { filters, change };
}
