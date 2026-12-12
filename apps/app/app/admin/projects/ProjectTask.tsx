import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Chip } from '@gredice/ui/Chip';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Add,
    Calendar,
    Edit,
    ExternalLink,
    ListTodo,
    User,
} from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import { KnownPages } from '../../../src/KnownPages';
import {
    type ProjectRow,
    projectIssueUrl,
    projectPriorities,
    projectStatuses,
} from './projectModel';

const dateFormat = new Intl.DateTimeFormat('hr', {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

export function ProjectTask({
    row: { item, parent, depth, status, done, total },
    board,
    section,
    canEdit,
    pending,
    today,
    onEdit,
    onAdd,
    onStatus,
    onDrag,
}: {
    row: ProjectRow;
    board: boolean;
    section?: string;
    canEdit: boolean;
    pending: boolean;
    today: string;
    onEdit: () => void;
    onAdd: () => void;
    onStatus: (value: string) => void;
    onDrag: (item: KnowledgeItem | null) => void;
}) {
    const { owner, category, dueDate } = item.fields;
    const priority = projectPriorities.find(
        (option) => option.value === item.fields.priority,
    );
    const issue = projectIssueUrl(item.fields.issueUrl);
    const draggable = board && canEdit && !pending;
    const documentLink = KnownPages.KnowledgePage(item.id);
    return (
        <li
            className={cx(
                'flex min-w-0 flex-wrap items-center gap-2 p-3 text-sm',
                board
                    ? 'rounded-lg border bg-card shadow-sm'
                    : 'hover:bg-muted/30',
                draggable && 'cursor-grab active:cursor-grabbing',
            )}
            draggable={draggable}
            onDragStart={(event) => {
                if (!draggable || event.target !== event.currentTarget) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.effectAllowed = 'move';
                onDrag(item);
            }}
            onDragEnd={() => onDrag(null)}
        >
            <div
                className={cx(
                    'min-w-0 space-y-1',
                    board ? 'w-full' : 'flex-auto basis-52',
                )}
                style={{
                    paddingInlineStart: board ? 0 : Math.min(depth, 4) * 16,
                }}
            >
                {parent && (
                    <div className="truncate text-xs text-muted-foreground">
                        {parent.title}
                    </div>
                )}
                <Link
                    prefetch={false}
                    className="font-medium [overflow-wrap:anywhere] hover:underline"
                    href={documentLink}
                    draggable={false}
                >
                    {item.title}
                </Link>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {section && <span>{section}</span>}
                    {category && <span>{category}</span>}
                    {owner && (
                        <span className="inline-flex min-w-0 items-center gap-1">
                            <User aria-hidden className="size-3.5 shrink-0" />
                            {owner}
                        </span>
                    )}
                    {dueDate && Number.isFinite(Date.parse(dueDate)) && (
                        <time
                            dateTime={dueDate}
                            className={cx(
                                'inline-flex items-center gap-1',
                                dueDate < today &&
                                    status.value !== 'done' &&
                                    'font-medium text-red-700 dark:text-red-300',
                            )}
                        >
                            <Calendar aria-hidden className="size-3.5" />
                            {dueDate < today && status.value !== 'done'
                                ? 'Kasni · '
                                : 'Rok '}
                            {dateFormat.format(new Date(dueDate))}
                        </time>
                    )}
                    {total > 0 && (
                        <span className="inline-flex items-center gap-1">
                            <ListTodo aria-hidden className="size-3.5" />
                            {done}/{total} podzadataka
                        </span>
                    )}
                    {priority && (
                        <Chip size="sm" color={priority.color}>
                            {priority.label} prioritet
                        </Chip>
                    )}
                    {issue && (
                        <a
                            className="inline-flex items-center gap-1 underline"
                            href={issue}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            GitHub{' '}
                            <ExternalLink aria-hidden className="size-3" />
                        </a>
                    )}
                </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1">
                {canEdit ? (
                    <>
                        <select
                            className="h-8 rounded-md border border-input bg-card px-1 text-xs"
                            aria-label={`Status · ${item.title}`}
                            value={status.value}
                            disabled={pending}
                            onChange={(event) => onStatus(event.target.value)}
                        >
                            {projectStatuses.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                        <IconButton
                            title={`Uredi · ${item.title}`}
                            size="sm"
                            disabled={pending}
                            onClick={onEdit}
                        >
                            <Edit className="size-4" />
                        </IconButton>
                        <IconButton
                            title={`Dodaj podzadatak · ${item.title}`}
                            size="sm"
                            disabled={pending}
                            onClick={onAdd}
                        >
                            <Add className="size-4" />
                        </IconButton>
                    </>
                ) : (
                    <Chip size="sm" color={status.color}>
                        {status.label}
                    </Chip>
                )}
            </div>
        </li>
    );
}
