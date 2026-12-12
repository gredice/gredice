import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { CalendarDatePicker } from '@gredice/ui/CalendarDatePicker';
import { IconButton } from '@gredice/ui/IconButton';
import { Calendar } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import type { DatabaseViewProps } from './databaseModel';
import { useKnowledgeContext } from './knowledgeHooks';
import type { useDatabaseViewDrag } from './useDatabaseViewDrag';

type RecordProps = Pick<DatabaseViewProps, 'base' | 'canEdit' | 'pending'> & {
    row: KnowledgeItem;
    day: string;
    drag: ReturnType<typeof useDatabaseViewDrag>;
    onScheduled: (date: string) => void;
};

export function DatabaseCalendarRecord({
    row,
    day,
    drag,
    base,
    canEdit,
    pending,
    onScheduled,
}: RecordProps) {
    const activeId = useKnowledgeContext()?.activeRecordId;
    const [open, setOpen] = useState(false);
    async function schedule(value: string) {
        setOpen(false);
        if (await drag.move(row, value)) {
            if (value) onScheduled(value);
        }
    }

    return (
        <li
            {...drag.source(row)}
            className={cx(
                'flex min-w-0 items-center gap-0.5 rounded-md pl-2 pr-0.5 text-xs font-medium [&[draggable=true]]:cursor-grab [&[draggable=true]]:active:cursor-grabbing',
                activeId === row.id && 'ring-2 ring-inset ring-primary',
                day
                    ? 'bg-sky-100 text-sky-950 dark:bg-sky-950 dark:text-sky-100'
                    : 'bg-muted',
            )}
        >
            <Link
                prefetch={false}
                href={`${base}/${row.id}`}
                aria-current={activeId === row.id ? true : undefined}
                draggable={false}
                title={row.title}
                className="min-w-0 flex-1 py-1.5 hover:underline"
            >
                <span className="line-clamp-2 [overflow-wrap:anywhere]">
                    {row.title}
                </span>
            </Link>
            {canEdit && (
                <CalendarDatePicker
                    open={open}
                    onOpenChange={setOpen}
                    trigger={
                        <IconButton
                            type="button"
                            size="xs"
                            title={`Promijeni datum · ${row.title}`}
                            disabled={pending}
                        >
                            <Calendar aria-hidden className="size-3.5" />
                        </IconButton>
                    }
                    min="1000-01-01"
                    max="9999-12-31"
                    disabled={pending}
                    value={day}
                    onValueChange={schedule}
                >
                    {day && (
                        <Button
                            size="sm"
                            variant="outlined"
                            fullWidth
                            disabled={pending}
                            onClick={() => void schedule('')}
                        >
                            Ukloni datum
                        </Button>
                    )}
                </CalendarDatePicker>
            )}
        </li>
    );
}
