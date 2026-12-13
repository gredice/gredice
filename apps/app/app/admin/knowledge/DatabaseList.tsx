import type {
    KnowledgeColumn,
    KnowledgeItem,
} from '@gredice/storage/knowledge';
import Link from 'next/link';
import { dateParts, property } from './databaseModel';
import type { MonthGroup } from './databaseMonths';
import { useKnowledgeContext } from './knowledgeHooks';

function display(value: string, column: KnowledgeColumn) {
    if (column.type === 'checkbox') return value === 'true' ? 'Da' : 'Ne';
    if (column.type === 'date') {
        const parts = dateParts(value);
        if (parts)
            return `${parts.day.split('-').reverse().join('. ')}. ${parts.time}`;
    }
    return value;
}

export function DatabaseList({
    rows,
    columns,
    months,
    base,
}: {
    rows: KnowledgeItem[];
    months?: MonthGroup[];
    columns: KnowledgeColumn[];
    base: '/knowledge' | '/admin/knowledge';
}) {
    const activeId = useKnowledgeContext()?.activeRecordId;
    if (months) {
        return months.map((month) => (
            <section key={month.key}>
                <h3 className="rounded bg-muted/50 px-2 py-1.5 text-sm font-medium">
                    {month.label} · {month.rows.length}
                </h3>
                <DatabaseList rows={month.rows} columns={columns} base={base} />
            </section>
        ));
    }
    const fields = columns.filter((c) => c.type !== 'relation');
    return (
        <ul className="divide-y">
            {rows.map((row) => (
                <li key={row.id}>
                    <Link
                        prefetch={false}
                        href={`${base}/${row.id}`}
                        aria-current={activeId === row.id ? true : undefined}
                        className="aria-[current=true]:bg-primary/10 flex flex-col gap-1 rounded px-2 py-3 text-sm hover:bg-muted sm:flex-row sm:items-center sm:gap-3"
                    >
                        <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                            {row.title}
                        </span>
                        <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground sm:max-w-[66%]">
                            {fields
                                .filter((c) => property(row, c.key))
                                .slice(0, 3)
                                .map((c) => (
                                    <span
                                        className="max-w-44 truncate"
                                        key={c.key}
                                    >
                                        <span className="sr-only">
                                            {c.name}{' '}
                                        </span>
                                        {display(property(row, c.key), c)}
                                    </span>
                                ))}
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}
