import type {
    KnowledgeColumn,
    KnowledgeFilter,
    KnowledgeItem,
} from '@gredice/storage/knowledge';
import type { RelationRow } from './DatabaseCell';
import {
    computed,
    dateParts,
    normalizedDate,
    optionsFor,
} from './databaseModel';
import { useKnowledgePeople } from './knowledgeHooks';

export function DatabaseFilterInput({
    column,
    filter,
    rows,
    relations,
    onChange,
}: {
    column: KnowledgeColumn;
    filter: KnowledgeFilter;
    rows: KnowledgeItem[];
    relations: RelationRow[];
    onChange: (value: string) => void;
}) {
    const people = useKnowledgePeople();
    const props = {
        'aria-label': 'Vrijednost',
        className:
            'h-9 min-w-0 max-w-full flex-1 basis-36 rounded-md border bg-card px-2 text-sm',
    };
    const { value } = filter;
    const field = column.type;
    if (
        ['checkbox', 'person', 'select', 'multi', 'relation'].includes(field) &&
        filter.operator !== 'contains'
    ) {
        const choices =
            field === 'relation'
                ? relations
                      .filter(
                          (r) =>
                              !column.targetDatabaseId ||
                              (r.isRecord &&
                                  r.parentId === column.targetDatabaseId),
                      )
                      .map((r) => [r.id, r.title] as const)
                : field === 'checkbox'
                  ? ([
                        ['true', 'Da'],
                        ['false', 'Ne'],
                    ] as const)
                  : [
                        ...new Set([
                            ...optionsFor(column, rows),
                            ...(field === 'person'
                                ? people.map((p) => p.name)
                                : []),
                        ]),
                    ].map((v) => [v, v] as const);
        return (
            <select
                {...props}
                value={value}
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="">Odaberite…</option>
                {value && !choices.some(([key]) => key === value) && (
                    <option value={value}>
                        {field === 'relation' ? 'Nedostupan zapis' : value}
                    </option>
                )}
                {choices.map(([key, label]) => (
                    <option key={key} value={key}>
                        {label}
                    </option>
                ))}
            </select>
        );
    }
    const day =
        field === 'date' &&
        filter.operator !== 'contains' &&
        (!value || dateParts(value));
    return (
        <input
            {...props}
            type={
                day
                    ? dateParts(value)?.time
                        ? 'datetime-local'
                        : 'date'
                    : 'text'
            }
            inputMode={
                field === 'number' || computed(column) ? 'decimal' : undefined
            }
            placeholder="Vrijednost"
            value={day ? normalizedDate(value) : value}
            maxLength={2048}
            onChange={(event) => onChange(event.target.value)}
        />
    );
}
