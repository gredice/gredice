import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Checkbox } from '@gredice/ui/Checkbox';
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
import { useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { BoardCardActions } from './BoardCardActions';
import { BoardQuickEntry } from './BoardQuickEntry';
import {
    newProject,
    type ProjectRow,
    projectDraft,
    projectIssueUrl,
    projectPriorities,
    projectStatuses,
} from './projectModel';
import type { BoardActions } from './useBoardActions';

const dateFormat = new Intl.DateTimeFormat('hr', {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

export function ProjectTask({
    row: { item, parent, depth, status, done, total, children },
    lane,
    section,
    actions,
    today,
    onEdit,
    onAdd,
}: {
    row: ProjectRow;
    lane?: KnowledgeItem[];
    section?: string;
    actions: BoardActions;
    today: string;
    onEdit: () => void;
    onAdd: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const canEdit = actions.canEdit(item);
    const board = !!lane;
    const { pending } = actions;
    const { owner, category, dueDate } = item.fields;
    const priority = projectPriorities.find(
        (option) => option.value === item.fields.priority,
    );
    const issue = projectIssueUrl(item.fields.issueUrl);
    const draggable = board && canEdit && !pending;
    const documentLink = KnownPages.KnowledgePage(item.id);
    function saveStatus(task: KnowledgeItem, value: string) {
        if (value === task.fields.status) return;
        actions.submit({
            ...projectDraft(task),
            fields: { ...task.fields, status: value },
        });
    }
    return (
        <li
            className={cx(
                'group/plan flex min-w-0 flex-wrap items-center gap-1.5 p-2 text-sm',
                board
                    ? 'rounded-lg border bg-card shadow-sm data-[insert=before]:border-t-primary data-[insert=after]:border-b-primary data-[insert=before]:shadow-[0_-2px_var(--primary)] data-[insert=after]:shadow-[0_2px_var(--primary)]'
                    : 'hover:bg-muted/30',
                draggable && 'cursor-grab active:cursor-grabbing',
            )}
            {...(lane && actions.source(item))}
            {...(lane && actions.target('status', status.value, lane, item))}
            aria-label={item.title}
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
                    className="inline-flex min-w-0 max-w-full items-center font-medium [overflow-wrap:anywhere] hover:underline max-md:min-h-10"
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
                        <button
                            type="button"
                            className="inline-flex items-center gap-1 hover:underline max-md:min-h-10"
                            aria-expanded={expanded}
                            onClick={() => setExpanded(!expanded)}
                        >
                            <ListTodo aria-hidden className="size-3.5" />
                            {done}/{total} podzadataka
                        </button>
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
            {canEdit ? (
                <BoardCardActions
                    item={item}
                    lane={lane}
                    status={status.value}
                    actions={actions}
                    statusControl={
                        <select
                            className="h-8 max-md:h-10 rounded-md border border-input bg-card px-1 text-xs max-md:text-base"
                            aria-label={`Status · ${item.title}`}
                            value={status.value}
                            disabled={pending}
                            onChange={(event) =>
                                saveStatus(item, event.target.value)
                            }
                        >
                            {projectStatuses.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    }
                >
                    <IconButton
                        title={`Uredi · ${item.title}`}
                        size="xs"
                        className="[@media(hover:none)]:size-11"
                        disabled={pending}
                        onClick={onEdit}
                    >
                        <Edit className="size-4" />
                    </IconButton>
                    <IconButton
                        title={`Dodaj podzadatak · ${item.title}`}
                        size="xs"
                        className="[@media(hover:none)]:size-11"
                        disabled={pending}
                        onClick={onAdd}
                    >
                        <Add className="size-4" />
                    </IconButton>
                </BoardCardActions>
            ) : (
                <Chip size="sm" color={status.color}>
                    {status.label}
                </Chip>
            )}
            {expanded && total > 0 && (
                <div className="basis-full min-w-0 space-y-2 border-t pt-2">
                    {children.map((child) => (
                        <div key={child.id} className="flex items-center gap-2">
                            <Checkbox
                                aria-label={`Završen podzadatak · ${child.title}`}
                                checked={child.fields.status === 'done'}
                                disabled={!canEdit || pending}
                                onCheckedChange={(checked) =>
                                    saveStatus(child, checked ? 'done' : 'todo')
                                }
                            />
                            <Link
                                prefetch={false}
                                draggable={false}
                                href={KnownPages.KnowledgePage(child.id)}
                                className="min-w-0 hover:underline [overflow-wrap:anywhere]"
                            >
                                {child.title}
                            </Link>
                        </div>
                    ))}
                    {canEdit && (
                        <BoardQuickEntry
                            label={`Brzo dodaj podzadatak · ${item.title}`}
                            pending={pending}
                            create={({ title, done }) =>
                                actions.submit(
                                    {
                                        ...newProject(item.sectionId, item),
                                        title,
                                    },
                                    done,
                                )
                            }
                        />
                    )}
                </div>
            )}
        </li>
    );
}
