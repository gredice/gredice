import { useEffect, useState } from 'react';
import type { FilterChoice, FilterOption } from './model';

export function useFilterLookup(lookup: FilterOption['lookup'], query: string) {
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<{
        query: string;
        attempt: number;
        choices?: FilterChoice[];
    }>();

    useEffect(() => {
        if (!lookup) return;
        const controller = new AbortController();
        const { signal } = controller;
        const timer = setTimeout(async () => {
            try {
                const choices = await lookup(query, signal);
                if (!signal.aborted) setResult({ query, attempt, choices });
            } catch {
                if (!signal.aborted) setResult({ query, attempt });
            }
        }, 250);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [lookup, query, attempt]);

    // Hide stale hits immediately, including during the debounce interval.
    const current =
        result?.query === query && result.attempt === attempt
            ? result
            : undefined;
    return {
        choices: current?.choices ?? [],
        loading: Boolean(lookup && !current),
        failed: Boolean(lookup && current && !current.choices),
        retry() {
            setAttempt((previous) => previous + 1);
        },
    };
}
