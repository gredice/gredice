import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Chip } from '@gredice/ui/Chip';
import { IconButton } from '@gredice/ui/IconButton';
import { FileText, Paperclip } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { KnownPages } from '../../../src/KnownPages';
import { documentDraft } from '../knowledge/knowledgeModel';
import { BoardCardActions } from '../projects/BoardCardActions';
import type { BoardActions } from '../projects/useBoardActions';
import { SocialPlanFormat } from './SocialPlanFormat';
import { SocialPlannerPostLink } from './SocialPlannerPostLink';
import {
    type PlannerEntry,
    planChannels,
    planFormat,
    plannerDateLabel,
    plannerStatus,
    plannerStatuses,
} from './socialPlannerModel';

export function SocialPlanRow({
    item,
    compact,
    drag,
    draggable,
    lane,
    onOpen,
}: {
    item: PlannerEntry;
    compact: boolean;
    drag?: BoardActions;
    draggable?: boolean;
    lane?: KnowledgeItem[];
    onOpen: (item: KnowledgeItem) => void;
}) {
    if (item.kind === 'post') {
        return (
            <li
                aria-label={item.title}
                className={cx(
                    'min-w-0 p-2',
                    compact && 'rounded-lg border bg-card',
                )}
            >
                <SocialPlannerPostLink post={item} compact={compact} />
            </li>
        );
    }
    const { fields } = item;
    const stage = plannerStatus(item);
    const mediaCount = fields.media?.length ?? 0;
    const editable = drag?.canEdit(item);
    const pageLink = (
        <IconButton
            title={`Otvori dokument · ${item.title}`}
            size="xs"
            className="[@media(hover:none)]:size-11"
            href={KnownPages.KnowledgePage(item.id)}
        >
            <FileText className="size-4" />
        </IconButton>
    );
    return (
        <li
            aria-label={item.title}
            {...(lane && drag?.target('status', stage.value, lane, item))}
            className={cx(
                'group/plan flex min-w-0 flex-wrap items-center gap-1 p-2',
                compact &&
                    'rounded-lg border bg-card data-[insert=before]:border-t-primary data-[insert=after]:border-b-primary data-[insert=before]:shadow-[0_-2px_var(--primary)] data-[insert=after]:shadow-[0_2px_var(--primary)]',
            )}
        >
            <button
                type="button"
                {...(draggable && drag?.source(item))}
                className={cx(
                    'flex min-w-0 flex-col gap-2 rounded-md p-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&[draggable=true]]:cursor-grab',
                    compact
                        ? 'basis-full'
                        : 'flex-auto basis-52 @xl/planner:flex-row @xl/planner:items-center',
                )}
                onClick={() => onOpen(item)}
            >
                <span className="flex flex-wrap items-center gap-2">
                    <span
                        className={cx(
                            'shrink-0 text-xs tabular-nums text-muted-foreground',
                            !compact && '@xl/planner:w-28',
                        )}
                    >
                        {plannerDateLabel(fields.plannedDate)}
                    </span>
                    <SocialPlanFormat format={planFormat(fields)} />
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                    <span className="block font-medium [overflow-wrap:anywhere]">
                        {item.title}
                    </span>
                    <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {[
                            planChannels(fields.channels).join(', '),
                            fields.contentType,
                            fields.owner,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                </span>
                {mediaCount > 0 && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Paperclip className="size-3.5" />
                        <span className="sr-only">Prilozi</span>
                        {mediaCount}
                    </span>
                )}
                {!compact && !editable && (
                    <Chip color={stage.color} variant="soft" size="sm">
                        {stage.label}
                    </Chip>
                )}
            </button>
            {editable && drag ? (
                <BoardCardActions
                    item={item}
                    lane={lane}
                    status={stage.value}
                    actions={drag}
                    statusControl={
                        <select
                            className="h-8 max-md:h-10 rounded-md border border-input bg-card px-1 text-xs max-md:text-base"
                            aria-label={`Status · ${item.title}`}
                            value={stage.value}
                            disabled={drag.pending}
                            onChange={(event) =>
                                drag.submit({
                                    ...documentDraft(item),
                                    fields: {
                                        ...fields,
                                        status: event.target.value,
                                    },
                                })
                            }
                        >
                            {plannerStatuses.map((status) => (
                                <option key={status.value} value={status.value}>
                                    {status.label}
                                </option>
                            ))}
                        </select>
                    }
                >
                    {pageLink}
                </BoardCardActions>
            ) : (
                pageLink
            )}
        </li>
    );
}
