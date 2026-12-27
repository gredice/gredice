'use client';

import { useEffect, useState } from 'react';

// Fragments stay out of incoming requests. Older emails and the Farm client
// use query strings. Reject duplicate values and remove both from history.
export function consumeAccountLink(key: 'token' | 'email') {
    const url = new URL(window.location.href);
    const values = [
        ...url.searchParams.getAll(key),
        ...new URLSearchParams(url.hash.slice(1)).getAll(key),
    ];
    if (values.length === 0) return undefined;
    window.history.replaceState(null, '', url.pathname);
    return values.length === 1 ? values[0].trim() : '';
}

export function useAccountLink(key: 'token' | 'email') {
    const [value, setValue] = useState<string>();

    useEffect(() => {
        function read(event?: HashChangeEvent) {
            const next = consumeAccountLink(key);
            // Strict Mode can repeat setup after the first read cleared the URL.
            setValue((previous) => next ?? (event ? '' : (previous ?? '')));
        }
        read();
        window.addEventListener('hashchange', read);
        return () => window.removeEventListener('hashchange', read);
    }, [key]);

    return value;
}
