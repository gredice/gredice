import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Add } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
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
            className="flex min-w-0 items-stretch gap-3 overflow-x-auto pb-3"
        >
            {values.map((value, index) => {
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
                                                    rect.top + rect.height / 2
                                              : false,
                                      );
                                  }
                                : undefined,
                        )}
                        className="w-72 max-w-[92%] shrink-0 space-y-2 rounded-xl border border-transparent bg-muted/50 p-2 transition-colors data-[drop-target]:border-sky-500 data-[drop-target]:bg-sky-100/60 dark:data-[drop-target]:bg-sky-950/60"
                    >
                        <header className="flex h-8 items-center gap-2 px-1">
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
                                    startDecorator={<Add className="size-4" />}
                                    onClick={create}
                                >
                                    Novi zapis
                                </Button>
                            ) : (
                                <p className="p-3 text-center text-xs text-muted-foreground">
                                    Nema zapisa
                                </p>
                            ))}
                        <ul className="space-y-2">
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
        </section>
    );
}
