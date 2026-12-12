import type {
    KnowledgeColumn,
    KnowledgeFilterGroup,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { IconButton } from '@gredice/ui/IconButton';
import { Close } from '@gredice/ui/icons';
import type { RelationRow } from './DatabaseCell';
import { filterLabel, needsValue, titleColumn } from './databaseModel';
import { orderBy } from './databaseRules';

export function DatabaseRuleChips({
    view,
    columns,
    relations,
    update,
    open,
}: {
    view: KnowledgeView;
    columns: KnowledgeColumn[];
    relations: RelationRow[];
    update: (value: Partial<KnowledgeView>) => void;
    open: () => void;
}) {
    const labels = new Map(
        [titleColumn, ...columns].map((column) => [column.key, column.name]),
    );
    const sorts = orderBy(view);
    function label(key: string, value: string) {
        const col = columns.find((c) => c.key === key);
        if (col?.type === 'relation' && value)
            return (
                relations.find((r) => r.id === value)?.title ??
                'Nedostupan zapis'
            );
        if (col?.type === 'checkbox' && value)
            return value === 'true' ? 'Da' : 'Ne';
        if (col?.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value))
            return `${value.split('-').reverse().join('. ')}.`;
        return value;
    }
    function summary(
        group: KnowledgeFilterGroup,
    ): { id: string; text: string }[] {
        return [
            ...(group.filters ?? []).map((filter) => ({
                id: filter.id,
                text: [
                    labels.get(filter.key),
                    filterLabel(
                        filter.operator,
                        columns.find((c) => c.key === filter.key),
                    ),
                    !needsValue(filter.operator)
                        ? ''
                        : label(filter.key, filter.value),
                ]
                    .filter(Boolean)
                    .join(' '),
            })),
            ...(group.groups ?? []).map((child) => ({
                id: child.id,
                text:
                    '(' +
                    (summary(child)
                        .map((part) => part.text)
                        .join(child.combine === 'or' ? ' ILI ' : ' I ') ||
                        'Prazna grupa') +
                    ')',
            })),
        ];
    }
    const parts = summary(view);
    if (!sorts.length && !parts.length) return null;
    const chips = [
        ...parts.map(({ id, text }, index) => ({
            id: `filter-${id}`,
            text,
            join: index > 0 ? (view.combine === 'or' ? 'ILI' : 'I') : '',
            remove: () =>
                update({
                    filters: view.filters?.filter((item) => item.id !== id),
                    groups: view.groups?.filter((item) => item.id !== id),
                }),
        })),
        ...sorts.map(({ key, descending }, index) => ({
            id: `sort-${key}`,
            text: `${index + 1}. ${labels.get(key)} ${descending ? '↓' : '↑'}`,
            join: '',
            remove: () =>
                update({
                    sorts: sorts.filter((sort) => sort.key !== key),
                    sort: undefined,
                    descending: undefined,
                }),
        })),
    ];
    return (
        <ul
            aria-label="Primijenjeni filtri i redoslijed"
            className="flex flex-wrap gap-1"
        >
            {chips.map((chip) => (
                <li
                    key={chip.id}
                    className="flex max-w-full items-center gap-1 text-xs"
                >
                    {chip.join && (
                        <span className="text-muted-foreground">
                            {chip.join}
                        </span>
                    )}
                    <span className="flex min-w-0 items-center rounded-full bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-100">
                        <button
                            type="button"
                            className="min-w-0 truncate rounded-l-full py-1.5 pl-3 hover:underline"
                            title={chip.text}
                            onClick={open}
                        >
                            {chip.text}
                        </button>
                        <IconButton
                            title={`Ukloni · ${chip.text}`}
                            size="xs"
                            className="rounded-full text-current"
                            onClick={chip.remove}
                        >
                            <Close className="size-3" />
                        </IconButton>
                    </span>
                </li>
            ))}
        </ul>
    );
}
