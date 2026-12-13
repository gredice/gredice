'use client';
import {
    columnTypes,
    type KnowledgeColumn,
    type KnowledgeItem,
    type KnowledgeRelation,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Modal } from '@gredice/ui/Modal';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useState } from 'react';
import { optionsFor, typeLabels } from './databaseModel';

export function DatabaseColumnDialog({
    initial,
    databases,
    columns,
    rows,
    pending,
    error,
    close,
    save,
}: {
    initial?: KnowledgeColumn;
    databases: KnowledgeRelation[];
    columns: KnowledgeColumn[];
    rows: KnowledgeItem[];
    pending: boolean;
    error: string;
    close: () => void;
    save: (column: KnowledgeColumn) => Promise<boolean>;
}) {
    const [name, setName] = useState(initial?.name ?? '');
    const [type, setType] = useState<KnowledgeColumn['type']>(
        initial?.type ?? 'text',
    );
    const [choices, setChoices] = useState(
        (initial ? optionsFor(initial, rows).slice(0, 200) : []).join('\n'),
    );
    const [expression, setExpression] = useState(initial?.expression ?? '');
    const [target, setTarget] = useState(initial?.targetDatabaseId ?? 'local');
    const [relation, setRelation] = useState(initial?.relation ?? '');
    const [aggregate, setAggregate] = useState<
        NonNullable<KnowledgeColumn['aggregate']>
    >(initial?.aggregate ?? 'count');
    const duplicate = columns.some(
        (c) =>
            c.key !== initial?.key &&
            c.name.toLowerCase() === name.trim().toLowerCase(),
    );
    const select = type === 'select' || type === 'multi' || type === 'person';
    const options = Array.from(
        new Set(
            choices
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
        ),
    );
    const source =
        type === 'rollup' &&
        columns.find((c) => c.key === relation)?.targetDatabaseId;
    const measures = (
        source
            ? (databases.find((d) => d.id === source)?.columns ?? [])
            : columns
    ).filter(
        (c) =>
            ['number', 'formula', 'rollup'].includes(c.type) &&
            (source || c.key !== initial?.key),
    );
    const valid =
        name.trim() &&
        !duplicate &&
        (!select || options.length <= 200) &&
        (!['select', 'multi'].includes(type) || options.length > 0) &&
        (type !== 'formula' || expression.trim()) &&
        (type !== 'rollup' ||
            (relation &&
                (aggregate === 'count' ||
                    measures.some((c) => c.key === expression))));
    const title = initial ? 'Uredi svojstvo' : 'Novo svojstvo';
    return (
        <Modal
            open
            onOpenChange={(open) => {
                if (!open && !pending) close();
            }}
            dismissible={!pending}
            title={title}
            className="ph-no-capture max-w-lg"
        >
            <form
                className="space-y-4"
                onSubmit={async (event) => {
                    event.preventDefault();
                    if (!valid || pending) return;
                    const key = initial?.key ?? crypto.randomUUID();
                    if (
                        await save({
                            key,
                            width: initial?.width,
                            hidden: initial?.hidden,
                            name: name.trim(),
                            type,
                            ...(type === 'relation' && target !== 'local'
                                ? { targetDatabaseId: target }
                                : {}),
                            ...(select ? { options } : {}),
                            ...(type === 'formula' ? { expression } : {}),
                            ...(type === 'rollup'
                                ? { relation, aggregate, expression }
                                : {}),
                        })
                    )
                        close();
                }}
            >
                <h2 className="font-semibold">{title}</h2>
                <Input
                    required
                    label="Naziv svojstva"
                    fullWidth
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={150}
                />
                <SelectItems
                    label="Vrsta svojstva"
                    items={columnTypes.map((value) => ({
                        value,
                        label: typeLabels[value],
                    }))}
                    value={type}
                    onValueChange={(value) => {
                        setType(value);
                        setExpression('');
                    }}
                />
                {type === 'relation' && (
                    <SelectItems
                        label="Povezana baza"
                        items={[
                            {
                                value: 'local',
                                label: 'Sve stranice u prostoru',
                            },
                            ...databases.map((db) => ({
                                value: db.id,
                                label: db.title,
                            })),
                        ]}
                        value={target}
                        onValueChange={setTarget}
                    />
                )}
                {select && (
                    <label className="block space-y-1 text-sm">
                        Vrijednosti, svaka u svom retku
                        <textarea
                            className="min-h-28 w-full rounded-md border bg-field p-2"
                            value={choices}
                            onChange={(e) => setChoices(e.target.value)}
                        />
                    </label>
                )}
                {type === 'formula' && (
                    <>
                        <Input
                            label="Izraz"
                            placeholder="[Količina] * [Cijena]"
                            fullWidth
                            value={expression}
                            maxLength={1024}
                            onChange={(e) => setExpression(e.target.value)}
                        />
                        <div className="flex flex-wrap gap-1">
                            {measures.map((c) => (
                                <Button
                                    key={c.key}
                                    size="sm"
                                    type="button"
                                    variant="outlined"
                                    onClick={() =>
                                        setExpression(
                                            (prev) => `${prev}[${c.name}]`,
                                        )
                                    }
                                >
                                    {c.name}
                                </Button>
                            ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            Uglate zagrade označavaju brojčana svojstva.
                            Argumente odvojite zarezom i razmakom ili točkom sa
                            zarezom.
                        </p>
                        <div className="space-y-1 rounded bg-muted p-2 text-xs">
                            <code className="block">
                                ROUND([Cijena] * 1.25, 2)
                            </code>
                            <code className="block">
                                IF([Količina] &gt; 0, [Cijena], 0)
                            </code>
                            <p>SUM · AVG · MIN · MAX · ABS · FLOOR · CEIL</p>
                        </div>
                    </>
                )}
                {type === 'rollup' && (
                    <>
                        <SelectItems
                            label="Veza"
                            items={columns
                                .filter(
                                    (c) =>
                                        c.type === 'relation' &&
                                        c.key !== initial?.key,
                                )
                                .map((c) => ({ value: c.key, label: c.name }))}
                            value={relation}
                            onValueChange={setRelation}
                        />
                        {!columns.some(
                            (c) =>
                                c.type === 'relation' && c.key !== initial?.key,
                        ) && (
                            <p className="text-sm">
                                Prvo dodajte svojstvo veze sa stranicom.
                            </p>
                        )}
                        <SelectItems<NonNullable<KnowledgeColumn['aggregate']>>
                            label="Izračun"
                            value={aggregate}
                            onValueChange={setAggregate}
                            items={[
                                {
                                    value: 'count',
                                    label: 'Broj povezanih stranica',
                                },
                                { value: 'first', label: 'Prva vrijednost' },
                                { value: 'sum', label: 'Zbroj' },
                                { value: 'average', label: 'Prosjek' },
                                { value: 'min', label: 'Minimum' },
                                { value: 'max', label: 'Maksimum' },
                            ]}
                        />
                        {aggregate !== 'count' && (
                            <SelectItems
                                label="Svojstvo povezanih zapisa"
                                items={measures.map((c) => ({
                                    value: c.key,
                                    label: c.name,
                                }))}
                                value={expression}
                                onValueChange={setExpression}
                            />
                        )}
                    </>
                )}
                {duplicate && (
                    <p role="alert">Već postoji svojstvo s tim nazivom.</p>
                )}
                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}
                <div className="flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="plain"
                        disabled={pending}
                        onClick={close}
                    >
                        Odustani
                    </Button>
                    <Button type="submit" disabled={!valid || pending}>
                        Spremi svojstvo
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
