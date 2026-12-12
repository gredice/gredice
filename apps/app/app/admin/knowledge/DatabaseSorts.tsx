import type { KnowledgeSort } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { ArrowUp, Close } from '@gredice/ui/icons';

export function DatabaseSorts({
    fields,
    sorts,
    update,
}: {
    fields: { label: string; value: string }[];
    sorts: KnowledgeSort[];
    update: (sorts: KnowledgeSort[]) => void;
}) {
    const unused = fields.filter(
        (field) => !sorts.some((sort) => sort.key === field.value),
    );
    return (
        <fieldset className="min-w-0 space-y-2 rounded-md border p-2 text-sm">
            <legend className="px-1 font-medium">Redoslijed</legend>
            {sorts.map(({ key, descending }, index) => {
                const change = (patch: Partial<KnowledgeSort>) =>
                    update(
                        sorts.map((sort, i) =>
                            i === index ? { ...sort, ...patch } : sort,
                        ),
                    );
                return (
                    <div
                        className="flex flex-wrap items-center gap-1"
                        key={key}
                    >
                        <span className="text-xs tabular-nums text-muted-foreground">
                            {index + 1}.
                        </span>
                        <select
                            aria-label={`Poredaj prema ${index + 1}`}
                            value={key}
                            className="h-8 min-w-0 max-w-full rounded-md border bg-card px-2"
                            onChange={(event) =>
                                change({ key: event.target.value })
                            }
                        >
                            {fields
                                .filter(
                                    (field) =>
                                        field.value === key ||
                                        unused.includes(field),
                                )
                                .map((field) => (
                                    <option
                                        key={field.value}
                                        value={field.value}
                                    >
                                        {field.label}
                                    </option>
                                ))}
                        </select>
                        <Button
                            size="sm"
                            variant="outlined"
                            onClick={() => change({ descending: !descending })}
                        >
                            {descending ? 'Silazno ↓' : 'Uzlazno ↑'}
                        </Button>
                        {index > 0 && (
                            <IconButton
                                size="xs"
                                title={`Pomakni pravilo ${index + 1} gore`}
                                onClick={() => {
                                    const next = sorts.slice();
                                    [next[index - 1], next[index]] = [
                                        next[index],
                                        next[index - 1],
                                    ];
                                    update(next);
                                }}
                            >
                                <ArrowUp className="size-4" />
                            </IconButton>
                        )}
                        <IconButton
                            size="xs"
                            title={`Ukloni redoslijed ${index + 1}`}
                            onClick={() =>
                                update(sorts.filter((sort) => sort.key !== key))
                            }
                        >
                            <Close className="size-4" />
                        </IconButton>
                    </div>
                );
            })}
            <Button
                size="xs"
                variant="plain"
                disabled={sorts.length >= 10 || !unused.length}
                onClick={() => update([...sorts, { key: unused[0].value }])}
            >
                + Redoslijed
            </Button>
        </fieldset>
    );
}
