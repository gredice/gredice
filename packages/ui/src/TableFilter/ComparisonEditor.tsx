import { Input } from '../Input';
import type { FilterOption } from './model';

export function ComparisonEditor({
    field,
    value,
    onChange,
}: {
    field: FilterOption;
    value: string;
    onChange: (value: string) => void;
}) {
    const numeric = field.kind === 'number';
    const [prefix, ...parts] = value.split(':');
    const operator =
        prefix === 'empty' || parts.length
            ? prefix
            : numeric
              ? 'gte'
              : 'contains';
    const start = numeric ? (parts[0] ?? '') : parts.join(':');
    const end = parts[1] ?? '';
    const range = operator === 'between';
    const reversed = range && start && end && Number(start) > Number(end);
    const unit = field.unit ? (
        <span className="pr-3 text-sm text-muted-foreground">{field.unit}</span>
    ) : undefined;

    function update(op: string, from: string, to: string) {
        if (op === 'empty') onChange('empty');
        else onChange([op, from, ...(op === 'between' ? [to] : [])].join(':'));
    }

    return (
        <div className="space-y-2">
            <select
                className="h-10 w-full rounded-md border border-input bg-field px-2 text-sm focus-visible:outline-ring md:h-9"
                aria-label="Uvjet"
                value={operator}
                onChange={(event) => update(event.target.value, start, end)}
            >
                {numeric ? (
                    <>
                        <option value="gte">Najmanje</option>
                        <option value="lte">Najviše</option>
                        <option value="between">Između</option>
                    </>
                ) : (
                    <>
                        <option value="contains">Sadrži</option>
                        <option value="eq">Jednako</option>
                    </>
                )}
                {!numeric && field.allowEmpty && (
                    <option value="empty">Prazno</option>
                )}
            </select>
            {operator !== 'empty' && (
                <Input
                    fullWidth
                    type={numeric ? 'number' : 'text'}
                    step={numeric ? 'any' : undefined}
                    maxLength={numeric ? undefined : 200}
                    label={range ? 'Od' : 'Vrijednost'}
                    value={start}
                    endDecorator={unit}
                    onChange={(event) =>
                        update(operator, event.target.value, end)
                    }
                />
            )}
            {range && (
                <Input
                    fullWidth
                    type="number"
                    step="any"
                    label="Do"
                    min={start || undefined}
                    value={end}
                    endDecorator={unit}
                    onChange={(event) =>
                        update(operator, start, event.target.value)
                    }
                />
            )}
            {reversed && (
                <p role="alert" className="text-sm text-destructive">
                    Donja granica ne može biti veća od gornje.
                </p>
            )}
        </div>
    );
}
