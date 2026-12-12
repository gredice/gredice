import Image from 'next/image';
import Link from 'next/link';
import { DatabaseCell } from './DatabaseCell';
import { type DatabaseViewProps, optionsFor, property } from './databaseModel';
import { useKnowledgeContext } from './knowledgeHooks';
import { fileUrl, imageSource } from './knowledgeModel';

export function DatabaseGallery({
    rows,
    columns,
    allRows,
    canEdit,
    pending,
    base,
    onChange,
}: Omit<DatabaseViewProps, 'column'>) {
    const activeId = useKnowledgeContext()?.activeRecordId;
    const cards = columns
        .filter((column) => column.type !== 'relation')
        .slice(0, 3)
        .map((column) => ({
            column,
            options: ['select', 'multi', 'person'].includes(column.type)
                ? optionsFor(column, allRows)
                : [],
        }));
    return (
        <ul
            aria-label="Galerija"
            className="grid grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))] gap-3"
        >
            {rows.map((row) => {
                const cover =
                    (row.fields.cover &&
                        imageSource(fileUrl(row.fields.cover))) ||
                    imageSource(
                        row.body.match(
                            /!\[[^\]\n]*\]\((\/api\/knowledge\/files\/[a-f\d-]+)\)/i,
                        )?.[1],
                    );
                const excerpt = row.body
                    .replace(/!\[[^\]\n]*\]\([^)]*\)/g, '')
                    .trim();
                return (
                    <li
                        key={row.id}
                        className="min-w-0 overflow-hidden rounded-lg border bg-card shadow-sm transition-colors hover:border-muted-foreground/50"
                    >
                        <Link
                            prefetch={false}
                            href={`${base}/${row.id}`}
                            aria-current={
                                activeId === row.id ? true : undefined
                            }
                            aria-label={row.title}
                            className="aria-[current=true]:bg-primary/10 group block focus-visible:outline-offset-[-3px]"
                        >
                            {cover ? (
                                <Image
                                    unoptimized
                                    src={cover}
                                    alt=""
                                    width={560}
                                    height={260}
                                    className="h-32 w-full object-cover"
                                />
                            ) : excerpt ? (
                                <div className="h-32 overflow-hidden border-b bg-muted/40 p-3 text-xs leading-5 text-muted-foreground">
                                    <span className="line-clamp-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
                                        {excerpt}
                                    </span>
                                </div>
                            ) : null}
                            <h3 className="p-3 text-sm font-semibold [overflow-wrap:anywhere] group-hover:underline">
                                {row.fields.icon && (
                                    <span aria-hidden className="mr-1">
                                        {row.fields.icon}
                                    </span>
                                )}
                                {row.title}
                            </h3>
                        </Link>
                        <dl className="px-3 pb-2">
                            {cards.map(({ column, options }) => (
                                <div
                                    key={column.key}
                                    className="grid grid-cols-[32%_minmax(0,1fr)] items-center gap-1"
                                >
                                    <dt
                                        className="truncate text-xs text-muted-foreground"
                                        title={column.name}
                                    >
                                        {column.name}
                                    </dt>
                                    <dd>
                                        <DatabaseCell
                                            column={column}
                                            label={`${column.name} · ${row.title}`}
                                            value={property(row, column.key)}
                                            options={options}
                                            editable={canEdit}
                                            pending={pending}
                                            onCommit={(value) =>
                                                onChange(row, column.key, value)
                                            }
                                        />
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </li>
                );
            })}
        </ul>
    );
}
