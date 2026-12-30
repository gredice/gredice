import { FilterInput } from '@gredice/ui/FilterInput';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { startTransition, useRef, useState } from 'react';

export function FilterInputHarness({
    answerTime = 0,
    instant = false,
    keepsOldAnswers = false,
}: {
    /** How long the page takes to answer. Only then the address changes. */
    answerTime?: number;
    instant?: boolean;
    /** Next drops the answer that a newer move has overtaken. */
    keepsOldAnswers?: boolean;
}) {
    const [history, setHistory] = useState([new URLSearchParams()]);
    const [answers, setAnswers] = useState<string[]>([]);
    const waiting = useRef<number | undefined>(undefined);
    const params = history[history.length - 1];

    function navigate(url: string, earlier: URLSearchParams[]) {
        const next = new URLSearchParams(url.split('?')[1] ?? '');
        if (!keepsOldAnswers) window.clearTimeout(waiting.current);
        waiting.current = window.setTimeout(() => {
            startTransition(() => {
                setHistory([...earlier, next]);
                setAnswers((all) => [...all, next.toString()]);
            });
        }, answerTime);
    }

    function goBack() {
        window.clearTimeout(waiting.current);
        setHistory(history.slice(0, -1));
    }

    function open(changes: Record<string, string>) {
        const next = new URLSearchParams(params);
        for (const [name, value] of Object.entries(changes)) {
            next.set(name, value);
        }
        navigate(`?${next}`, history);
    }

    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'filter-input',
                back: goBack,
                forward() {},
                refresh() {},
                replace: (url) => navigate(url, history.slice(0, -1)),
                push: (url) => navigate(url, history),
                prefetch: async () => {},
            }}
        >
            <PathnameContext.Provider value="/admin/automations">
                <SearchParamsContext.Provider value={params}>
                    <FilterInput
                        searchParamName="q"
                        fieldName="q"
                        instant={instant}
                    />
                    <output>{params.toString() || 'bez filtra'}</output>
                    <button
                        type="button"
                        onClick={() => open({ status: 'off' })}
                    >
                        Isključene
                    </button>
                    <button type="button" onClick={() => open({ q: 'gar' })}>
                        Prikaz „gar”
                    </button>
                    <button type="button" onClick={goBack}>
                        Natrag
                    </button>
                    <p data-testid="answers">{answers.join(' ')}</p>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
