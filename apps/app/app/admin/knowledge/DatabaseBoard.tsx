import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Add, Down } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useRef, useState } from 'react';
import { compareCards } from '../projects/boardModel';
import { DatabaseBoardCard } from './DatabaseBoardCard';
import {
    type DatabaseViewProps,
    optionsFor,
    property,
    titleKey,
} from './databaseModel';
import { useDatabaseViewDrag } from './useDatabaseViewDrag';

const swatches = [
    'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100',
    'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
    'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100',
    'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-100',
    'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100',
];

export function DatabaseBoard(props: DatabaseViewProps) {
    const { rows, allRows, columns, column, canEdit, pending, base, onCreate } =
        props;
    const drag = useDatabaseViewDrag(props);
    const viewport = useRef<HTMLDivElement>(null);
    const [closed, setClosed] = useState(new Set<string>());
    function reveal(value: string) {
        setClosed((old) => {
            const open = new Set(old);
            open.delete(value);
            return open;
        });
    }
    const group = (row: KnowledgeItem) => property(row, column.key);
    // Filtering cards must leave the empty destinations available.
    const values = [...optionsFor(column, allRows).filter(Boolean), ''];
    const { onPlace } = props;
    const groups = Map.groupBy(
        onPlace ? [...rows].sort(compareCards) : rows,
        group,
    );
    const summaryColumns = columns
        .filter(
            (cell) =>
                cell.key !== titleKey &&
                cell.key !== column.key &&
                !cell.hidden &&
                cell.type !== 'relation',
        )
        .slice(0, 2)
        .map((cell) => ({
            column: cell,
            options: ['person', 'select', 'multi'].includes(cell.type)
                ? optionsFor(cell, allRows)
                : [],
        }));

    return (
        <section
            aria-label={`Ploča · ${column.name}`}
            aria-busy={pending}
            className="min-w-0 space-y-2"
        >
            <select
                className="block h-10 w-full rounded-md border bg-background px-2 text-sm md:hidden"
                aria-label="Prijeđi na grupu"
                value=""
                disabled={pending}
                onChange={(event) => {
                    const index = Number(event.currentTarget.value);
                    reveal(values[index]);
                    requestAnimationFrame(() =>
                        viewport.current?.children[index]?.scrollIntoView({
                            block: 'nearest',
                            inline: 'start',
                        }),
                    );
                }}
            >
                <option disabled value="">
                    Prijeđi na grupu…
                </option>
                {values.map((value, index) => (
                    <option key={value} value={index}>
                        {value || 'Bez vrijednosti'} ·{' '}
                        {groups.get(value)?.length ?? 0}
                    </option>
                ))}
            </select>
            <div
                ref={viewport}
                className="flex min-w-0 snap-x items-start gap-3 overflow-x-auto overscroll-x-contain pb-2"
            >
                {values.map((value, index) => {
                    if (closed.has(value))
                        return (
                            <button
                                type="button"
                                className="flex min-h-32 w-12 shrink-0 snap-start items-center gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs font-medium [writing-mode:vertical-rl] hover:bg-muted"
                                aria-expanded={false}
                                aria-label={`Proširi grupu · ${value || 'Bez vrijednosti'}`}
                                key={value}
                                onClick={() => reveal(value)}
                            >
                                <Down className="size-4" />
                                {value || 'Bez vrijednosti'} ·{' '}
                                {groups.get(value)?.length ?? 0}
                            </button>
                        );
                    const cards = groups.get(value) ?? [];
                    const label = value || 'Bez vrijednosti';
                    const create = () => onCreate({ [column.key]: value });
                    return (
                        <section
                            key={value}
                            aria-label={label}
                            {...drag.target(
                                value,
                                onPlace
                                    ? (source, event) => {
                                          const node =
                                              event.target instanceof Element
                                                  ? event.target.closest<HTMLElement>(
                                                        '[data-record-id]',
                                                    )
                                                  : null;
                                          const target = cards.find(
                                              (card) =>
                                                  card.id ===
                                                  node?.dataset.recordId,
                                          );
                                          const rect =
                                              node?.getBoundingClientRect();
                                          onPlace(
                                              source,
                                              value,
                                              target,
                                              rect
                                                  ? event.clientY >
                                                        rect.top +
                                                            rect.height / 2
                                                  : false,
                                          );
                                      }
                                    : undefined,
                            )}
                            className="w-72 max-w-[92%] min-h-32 shrink-0 snap-start space-y-2 rounded-xl border border-transparent bg-muted/50 p-2 transition-colors data-[drop-target]:border-sky-500 data-[drop-target]:bg-sky-100/60 dark:data-[drop-target]:bg-sky-950/60"
                        >
                            <header className="flex h-8 items-center gap-2 px-1">
                                <IconButton
                                    title={`Sažmi grupu · ${label}`}
                                    aria-expanded
                                    size="xs"
                                    className="[@media(hover:none)]:size-10"
                                    disabled={pending}
                                    onClick={() =>
                                        setClosed((old) =>
                                            new Set(old).add(value),
                                        )
                                    }
                                >
                                    <Down className="size-3.5" />
                                </IconButton>
                                <h3
                                    className={cx(
                                        'truncate rounded-md px-2 py-1 text-xs font-medium',
                                        value
                                            ? swatches[index % swatches.length]
                                            : 'bg-muted text-muted-foreground',
                                    )}
                                    title={label}
                                >
                                    {label}
                                </h3>
                                <span className="mr-auto text-xs text-muted-foreground tabular-nums">
                                    {cards.length}
                                </span>
                                {canEdit && cards.length > 0 && (
                                    <IconButton
                                        title={`Novi zapis · ${label}`}
                                        size="xs"
                                        disabled={pending}
                                        onClick={create}
                                    >
                                        <Add aria-hidden className="size-4" />
                                    </IconButton>
                                )}
                            </header>
                            {cards.length === 0 &&
                                (canEdit ? (
                                    <Button
                                        variant="plain"
                                        size="sm"
                                        fullWidth
                                        className="h-12 border border-dashed text-muted-foreground"
                                        aria-label={`Novi zapis · ${label}`}
                                        disabled={pending}
                                        startDecorator={
                                            <Add className="size-4" />
                                        }
                                        onClick={create}
                                    >
                                        Novi zapis
                                    </Button>
                                ) : (
                                    <p className="p-3 text-center text-xs text-muted-foreground">
                                        Nema zapisa
                                    </p>
                                ))}
                            <ul
                                className={cx(
                                    'space-y-2 overflow-y-auto pe-0.5',
                                    props.compact
                                        ? 'max-h-[min(18rem,40dvh)]'
                                        : 'max-h-[55dvh]',
                                )}
                            >
                                {cards.map((row, index) => (
                                    <DatabaseBoardCard
                                        key={row.id}
                                        row={row}
                                        group={value}
                                        onPlace={onPlace}
                                        previous={cards[index - 1]}
                                        next={cards[index + 1]}
                                        values={values}
                                        cells={summaryColumns}
                                        column={column}
                                        base={base}
                                        pending={pending}
                                        canEdit={canEdit}
                                        drag={drag}
                                        onChange={props.onChange}
                                    />
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </section>
    );
}
