'use client';

import { useEffect, useState } from 'react';

// Only restore a list after opening a detail in this tab, never persist
// searches across sessions or send them to analytics in the address bar.
const previews = new Map<string, { query: string; offset: number }>();

export function useHandbookSearch(path: 'operations' | 'plants') {
    const [query, setQuery] = useState('');
    useEffect(() => {
        const saved = previews.get(path);
        if (!saved) return;
        setQuery(saved.query);
        const frame = requestAnimationFrame(() => {
            window.scrollTo({ top: saved.offset, behavior: 'instant' });
            previews.delete(path);
        });
        return () => cancelAnimationFrame(frame);
    }, [path]);
    function remember() {
        previews.set(path, { query, offset: window.scrollY });
    }
    return { query, setQuery, remember };
}
