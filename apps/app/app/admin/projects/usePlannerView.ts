import type {
    KnowledgeItem,
    KnowledgeSort,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { useEffect, useState } from 'react';
import type { saveKnowledge } from '../knowledge/actions';
import { useDatabaseViews } from '../knowledge/databasePreferences';
import { useKnowledgeContext } from '../knowledge/knowledgeHooks';
import type { changePersonalView } from '../knowledge/personalViewActions';

export type PlannerViews = {
    parent: KnowledgeItem;
    personal: KnowledgeView[];
    scope: string;
    canEdit: boolean;
};

type Options = {
    planner: 'project' | 'social';
    scope?: string;
    month: string;
    initialFilters?: Record<string, string>;
    statuses: ReadonlyArray<{ value: string }>;
    plannerViews?: PlannerViews;
    save?: typeof saveKnowledge;
    personalViewAction?: typeof changePersonalView;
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

function layout(type: string, planner: Options['planner']) {
    if (type === 'list' || type === 'table') return 'list';
    if (type === 'calendar' && planner === 'social') return 'calendar';
    return 'board';
}

function rules(filters: Record<string, string>, view: KnowledgeView) {
    return Object.entries(filters).flatMap(([key, value]) =>
        value
            ? [
                  {
                      key,
                      value,
                      id: view.filters?.find((f) => f.key === key)?.id ?? key,
                      operator: 'equals' as const,
                  },
              ]
            : [],
    );
}

function matches(view: KnowledgeView, filters: Record<string, string>) {
    return (
        view.filters?.length === Object.keys(filters).length &&
        view.filters.every(
            (f) => f.operator === 'equals' && filters[f.key] === f.value,
        )
    );
}

export function usePlannerView(options: Options) {
    const workspace = useKnowledgeContext();
    const scope = options.scope ?? workspace?.preferenceScope;
    const source = options.plannerViews;
    const key = scope && !source ? `gredice:${options.planner}:${scope}` : '';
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

    function updateLocal(changes: Partial<Settings>) {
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
    // Native Knowledge planners share the same per-account tab storage as
    // other databases. The cross-section screens keep their local settings.
    const [saved, setSaved] = useState<KnowledgeItem>();
    const parent =
        source &&
        saved?.id === source.parent.id &&
        saved.version > source.parent.version
            ? saved
            : source?.parent;
    const [pending, setPending] = useState(false);
    const [applied, setApplied] = useState<Record<string, string>>();
    const fallback: KnowledgeView =
        planner === 'project'
            ? { id: 'board', type: 'board', name: 'Projekti' }
            : { id: 'calendar', type: 'calendar', name: 'Objave' };
    const shared = parent?.fields.plannerViews?.length
        ? parent.fields.plannerViews
        : [fallback];
    const linked =
        initialFilters && shared.find((v) => matches(v, initialFilters));
    const prefs = useDatabaseViews(
        { views: shared, columns: [] },
        source
            ? `gredice:view:${source.scope}:${source.parent.id}:${source.parent.id}:-1`
            : '',
        !source,
        source?.personal ?? [],
        linked?.id,
    );
    // A category/status deep link overrides remembered filters once and
    // never modifies a saved tab until the user explicitly saves.
    const requested =
        initialFilters &&
        applied !== initialFilters &&
        !matches(prefs.view, initialFilters);
    const current = requested
        ? { ...prefs.view, filters: rules(initialFilters, prefs.view) }
        : prefs.view;
    const filters = Object.fromEntries(
        current.filters
            ?.filter((rule) => rule.operator === 'equals' && rule.value)
            .map(({ key, value }) => [key, value]) ?? [],
    );
    const activeSort: KnowledgeSort | undefined = source
        ? current.sorts?.[0]
        : undefined;

    function edit(changes: Partial<KnowledgeView>) {
        if (pending) return;
        setApplied(initialFilters);
        prefs.edit({ ...current, ...changes });
    }
    function update(changes: Partial<Settings>) {
        if (!source) return updateLocal(changes);
        if (changes.month) return updateLocal({ month: changes.month });
        edit({
            ...(changes.view ? { type: layout(changes.view, planner) } : {}),
            ...(changes.filters
                ? { filters: rules(changes.filters, current) }
                : {}),
            ...(changes.collapsed ? { hidden: changes.collapsed } : {}),
        });
    }
    function select(id: string, shared?: boolean) {
        setApplied(initialFilters);
        prefs.select(id, shared);
    }

    return {
        ...settings,
        ...(source
            ? {
                  view: layout(current.type, planner),
                  filters,
                  collapsed: current.hidden ?? [],
              }
            : {}),
        embedded: !!workspace,
        activeSort,
        update,
        planner,
        source,
        parent,
        setSaved,
        pending,
        setPending,
        shared,
        prefs,
        current,
        dirty: !!prefs.draft || !!requested,
        save: options.save,
        personalViewAction: options.personalViewAction,
        edit,
        select,
        discard() {
            setApplied(initialFilters);
            prefs.discard();
        },
    };
}
