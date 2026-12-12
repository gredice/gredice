import {
    type EntityCompletenessAttributeDefinition,
    type EntityCompletenessEntity,
    getEntityCompleteness,
} from '@gredice/storage/entityCompleteness';
import {
    type FilterOption,
    isValidFilterValue,
    parseSelection,
} from '@gredice/ui/TableFilter/model';

export const completionField: FilterOption = {
    key: 'completion',
    label: 'Ispunjenost',
    kind: 'multi',
    options: [
        { value: 'complete', label: 'Ispunjeni' },
        { value: 'incomplete', label: 'Nepotpuni' },
    ],
};

export const stateField: FilterOption = {
    key: 'state',
    label: 'Status objave',
    kind: 'multi',
    options: [
        { value: 'draft', label: 'Skica' },
        { value: 'published', label: 'Objavljeno' },
    ],
};

function matches(selection: ReturnType<typeof parseSelection>, value: string) {
    return (
        !selection.values.length ||
        selection.values.includes(value) !== selection.excluded
    );
}

export function filterDirectorySelection<
    T extends EntityCompletenessEntity & { id: number },
>(
    entities: T[],
    definitions: EntityCompletenessAttributeDefinition[],
    {
        completion = '',
        state = '',
        operations = '',
    }: { completion?: string; state?: string; operations?: string },
) {
    if (
        !isValidFilterValue(completionField, completion) ||
        !isValidFilterValue(stateField, state)
    )
        return [];
    const publishState = parseSelection(state);
    const completeness = parseSelection(completion);
    const selected = parseSelection(operations);
    if (operations && operations !== 'all') {
        const ids = new Set(entities.map(({ id }) => String(id)));
        if (
            !selected.values.length ||
            selected.values.join(',') !== operations.replace(/^!/, '') ||
            selected.values.length > 50 ||
            selected.values.some((id) => !ids.has(id))
        )
            return [];
    }
    return entities.filter(
        (entity) =>
            matches(selected, String(entity.id)) &&
            matches(publishState, entity.state ?? '') &&
            (!completeness.values.length ||
                matches(
                    completeness,
                    getEntityCompleteness(entity, definitions).isComplete
                        ? 'complete'
                        : 'incomplete',
                )),
    );
}
