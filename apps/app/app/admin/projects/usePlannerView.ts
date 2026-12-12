import { useEffect, useState } from 'react';
import { useKnowledgeContext } from '../knowledge/knowledgeHooks';

type Options = {
    planner: 'project' | 'social';
    scope?: string;
    month: string;
    initialFilters?: Record<string, string>;
    statuses: ReadonlyArray<{ value: string }>;
};

type Settings = {
    view: string;
    month: string;
    filters: Record<string, string>;
    collapsed: string[];
};

// Store presentation choices only. Search terms, names, categories, channel
// labels and section identifiers must stay out of browser storage.
function safeSettings(
    value: Partial<Settings>,
    { planner, month, statuses }: Options,
): Settings {
    const filters: Record<string, string> = {};
    const saved = value.filters;
    if (saved?.status && statuses.some((s) => s.value === saved.status))
        filters.status = saved.status;
    if (planner === 'project') {
        if (
            saved?.priority &&
            ['low', 'medium', 'high'].includes(saved.priority)
        )
            filters.priority = saved.priority;
        if (
            saved?.scope &&
            ['roots', 'overdue', 'open', 'unassigned'].includes(saved.scope)
        )
            filters.scope = saved.scope;
    }
    const collapsed = value.collapsed;
    return {
        filters,
        view:
            value.view === 'list' || value.view === 'board'
                ? value.view
                : planner === 'social'
                  ? 'calendar'
                  : 'board',
        month:
            planner === 'social' &&
            typeof value.month === 'string' &&
            /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value.month)
                ? value.month
                : month,
        collapsed: Array.isArray(collapsed)
            ? statuses
                  .filter((s) => collapsed.includes(s.value))
                  .map((s) => s.value)
            : [],
    };
}

export function usePlannerView(options: Options) {
    const workspace = useKnowledgeContext();
    const scope = options.scope ?? workspace?.preferenceScope;
    const key = scope ? `gredice:${options.planner}:${scope}` : '';
    const [state, setState] = useState<{ key: string; settings: Settings }>();
    const { planner, initialFilters, month, statuses } = options;
    const defaults = safeSettings({}, options);
    const settings =
        state?.key === key
            ? state.settings
            : { ...defaults, filters: initialFilters ?? {} };
    useEffect(() => {
        if (!key) return;
        try {
            const raw = JSON.parse(localStorage.getItem(key) ?? '{}');
            const saved = safeSettings(raw, { planner, month, statuses });
            // Explicit project links supersede previously selected filters.
            if (initialFilters) saved.filters = initialFilters;
            setState({ key, settings: saved });
        } catch {
            /* Storage may be disabled or stale. */
        }
    }, [key, planner, month, statuses, initialFilters]);

    function update(changes: Partial<Settings>) {
        const next = { ...settings, ...changes };
        setState({ key, settings: next });
        if (!key) return;
        try {
            localStorage.setItem(
                key,
                JSON.stringify(safeSettings(next, options)),
            );
        } catch {
            /* Retain the in-memory view. */
        }
    }
    return { ...settings, embedded: !!workspace, update };
}
