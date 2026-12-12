import { type FilterGroup, type FilterOption, parseSelection } from './model';

export function filterLabel(field: FilterOption, value: string) {
    if (field.kind === 'multi') {
        const { excluded, values } = parseSelection(value);
        const names = values.map(
            (id) =>
                field.options.find((choice) => choice.value === id)?.label ??
                `#${id}`,
        );
        const summary =
            names.length > 2
                ? `${names[0]} +${names.length - 1}`
                : names.join(' ili ');
        return excluded ? `Osim ${summary}` : summary;
    }
    if (field.kind === 'date' && value.includes('..'))
        return value
            .split('..')
            .map((day) => `${day.split('-').reverse().join('.')}.`)
            .join(' – ');
    if (field.kind === 'text')
        return value === 'empty'
            ? 'Prazno'
            : value.replace(/^contains:/, 'Sadrži ').replace(/^eq:/, '= ');
    if (field.kind === 'number')
        return [
            value
                .replace(/^gte:/, '≥ ')
                .replace(/^lte:/, '≤ ')
                .replace(/^between:/, '')
                .replace(':', ' – '),
            field.unit,
        ]
            .filter(Boolean)
            .join(' ');
    return (
        field.options.find((choice) => choice.value === value)?.label ?? value
    );
}

export function groupLabel(group: FilterGroup, fields: FilterOption[]): string {
    return group.rules
        .map((rule) => {
            if ('rules' in rule) return `(${groupLabel(rule, fields)})`;
            const field = fields.find((field) => field.key === rule.key);
            return field
                ? `${field.label} · ${filterLabel(field, rule.value)}`
                : 'Nepoznat uvjet';
        })
        .join(group.join === 'and' ? ' I ' : ' ILI ');
}
