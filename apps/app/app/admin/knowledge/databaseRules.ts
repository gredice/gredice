import type {
    KnowledgeFilter,
    KnowledgeFilterGroup,
    KnowledgeSort,
    KnowledgeView,
} from '@gredice/storage/knowledge';

export function orderBy(view: KnowledgeView): KnowledgeSort[] {
    return (
        view.sorts ??
        (view.sort === undefined
            ? []
            : [{ key: view.sort, descending: view.descending }])
    );
}

export function matchGroup(
    group: KnowledgeFilterGroup,
    matches: (filter: KnowledgeFilter) => boolean,
): boolean {
    const { filters = [], groups = [] } = group;
    // A group with no rules has no effect, also when nested in an OR.
    const filled = groups.filter(hasRules);
    if (!filters.length && !filled.length) return true;
    return group.combine === 'or'
        ? filters.some(matches) ||
              filled.some((child) => matchGroup(child, matches))
        : filters.every(matches) &&
              filled.every((child) => matchGroup(child, matches));
}

export function hasRules(group: KnowledgeFilterGroup): boolean {
    return !!group.filters?.length || !!group.groups?.some(hasRules);
}

export function ruleCount(group: KnowledgeFilterGroup): number {
    return (
        (group.filters?.length ?? 0) +
        (group.groups ?? []).reduce((sum, g) => sum + 1 + ruleCount(g), 0)
    );
}

// Prefill only predicates guaranteed to hold for every branch.
export function requiredFilters(
    group: KnowledgeFilterGroup,
): KnowledgeFilter[] {
    if (group.combine === 'or') return [];
    return [
        ...(group.filters ?? []),
        ...(group.groups ?? []).flatMap(requiredFilters),
    ];
}

export function newFilter(key = ''): KnowledgeFilter {
    return { id: crypto.randomUUID(), key, operator: 'contains', value: '' };
}
