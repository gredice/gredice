import type {
    KnowledgeItem,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Chip, type ChipProps } from '@gredice/ui/Chip';
import { IconButton } from '@gredice/ui/IconButton';
import { Add, Left, Navigate } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useRef, useState } from 'react';
import { BoardQuickEntry, type QuickEntry } from './BoardQuickEntry';
import type { BoardActions } from './useBoardActions';

type Lane = {
    value: string;
    label: string;
    color: ChipProps['color'];
    items: KnowledgeItem[];
    count?: number;
    readOnly?: boolean;
    content: ReactNode;
};

export function BoardLanes({
    lanes,
    actions,
    destinations,
    noun,
    create,
    collapsed,
    onCollapse,
}: {
    lanes: Lane[];
    actions: BoardActions;
    destinations: KnowledgeSection[];
    noun: 'zadatak' | 'plan';
    create: (status: string, entry?: QuickEntry) => void;
    collapsed: string[];
    onCollapse: (collapsed: string[]) => void;
}) {
    const track = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState('');
    const current = lanes.find((l) => l.value === active) ?? lanes[0];
    function jump(value: string) {
        const index = lanes.findIndex((lane) => lane.value === value);
        const row = track.current;
        const column = row?.children[index];
        if (row && column) {
            row.scrollLeft +=
                column.getBoundingClientRect().left -
                row.getBoundingClientRect().left;
            setActive(value);
        }
    }

    return (
        <div className="@container/lanes min-w-0 space-y-2">
            {lanes.length > 1 && (
                <div className="flex items-center gap-2 @xl/lanes:hidden">
                    <label className="flex w-full items-center gap-2 text-sm text-muted-foreground">
                        Stupac
                        <select
                            aria-label="Stupac ploče"
                            className="h-11 min-w-0 flex-1 rounded-md border bg-card px-2 text-base text-foreground"
                            value={current?.value ?? ''}
                            onChange={(event) => jump(event.target.value)}
                        >
                            {lanes.map((lane) => (
                                <option key={lane.value} value={lane.value}>
                                    {lane.label} ·{' '}
                                    {lane.count ?? lane.items.length}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
            )}
            <div
                ref={track}
                data-board-lanes=""
                className="relative flex min-w-0 snap-x snap-mandatory items-start gap-2 overflow-x-auto overscroll-x-contain pb-2 @xl/lanes:snap-none"
                onScroll={(event) => {
                    const row = event.currentTarget;
                    const left = row.getBoundingClientRect().left;
                    const index = Array.from(row.children).findIndex(
                        (el) =>
                            el.getBoundingClientRect().right - left >
                            row.clientWidth / 2,
                    );
                    if (index >= 0 && row.scrollWidth > row.clientWidth)
                        setActive(lanes[index].value);
                }}
            >
                {lanes.map((lane) => {
                    const canCreate = !lane.readOnly && destinations.length > 0;
                    const hidden =
                        lanes.length > 1 && collapsed.includes(lane.value);
                    const label = `${noun} – ${lane.label}`;
                    return (
                        <section
                            key={lane.value}
                            aria-label={lane.label}
                            className={cx(
                                'flex min-h-28 min-w-0 shrink-0 basis-full snap-start flex-col rounded-lg bg-muted/50 p-1.5 data-[plan-over]:ring-2 data-[plan-over]:ring-inset data-[plan-over]:ring-primary',
                                hidden
                                    ? '@xl/lanes:basis-12'
                                    : '@xl/lanes:grow @xl/lanes:basis-56',
                            )}
                            {...(!lane.readOnly &&
                                actions.target(
                                    'status',
                                    lane.value,
                                    lane.items,
                                ))}
                        >
                            <div
                                className={cx(
                                    'flex items-center gap-1',
                                    hidden
                                        ? '@xl/lanes:flex-col-reverse'
                                        : 'mb-1',
                                )}
                            >
                                <h2
                                    className={cx(
                                        'mr-auto min-w-0 text-sm font-medium',
                                        hidden &&
                                            '@xl/lanes:mx-auto @xl/lanes:pb-2 @xl/lanes:[writing-mode:vertical-rl]',
                                    )}
                                >
                                    <Chip variant="soft" color={lane.color}>
                                        {lane.label} ·{' '}
                                        {lane.count ?? lane.items.length}
                                    </Chip>
                                </h2>
                                {!hidden && canCreate && (
                                    <IconButton
                                        size="xs"
                                        className="max-md:size-11"
                                        title={`Dodaj ${label}`}
                                        disabled={actions.pending}
                                        onClick={() => create(lane.value)}
                                    >
                                        <Add className="size-4" />
                                    </IconButton>
                                )}
                                {lanes.length > 1 && (
                                    <IconButton
                                        title={`${hidden ? 'Proširi' : 'Sažmi'} · ${lane.label}`}
                                        size="xs"
                                        className="max-md:size-11"
                                        aria-expanded={!hidden}
                                        onClick={() =>
                                            onCollapse(
                                                hidden
                                                    ? collapsed.filter(
                                                          (s) =>
                                                              s !== lane.value,
                                                      )
                                                    : [
                                                          ...collapsed,
                                                          lane.value,
                                                      ],
                                            )
                                        }
                                    >
                                        {hidden ? (
                                            <Navigate className="size-4" />
                                        ) : (
                                            <Left className="size-4" />
                                        )}
                                    </IconButton>
                                )}
                            </div>
                            <div hidden={hidden}>
                                {canCreate && (
                                    <BoardQuickEntry
                                        key={destinations
                                            .map((s) => s.id)
                                            .join(',')}
                                        label={`Brzo dodaj ${label}`}
                                        pending={actions.pending}
                                        destinations={destinations}
                                        create={(entry) =>
                                            create(lane.value, entry)
                                        }
                                    />
                                )}
                                <div
                                    className="max-h-[max(14rem,58dvh)] min-w-0 overflow-y-auto p-0.5"
                                    data-board-scroll=""
                                >
                                    {lane.content}
                                </div>
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
}
