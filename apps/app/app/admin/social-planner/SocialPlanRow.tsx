import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { Chip } from '@gredice/ui/Chip';
import { Paperclip } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { plannerDateLabel, plannerStatus } from './socialPlannerModel';
import type { PlanDrag } from './usePlanDrag';

export function SocialPlanRow({
    item,
    compact,
    drag,
    onOpen,
}: {
    item: KnowledgeItem;
    compact: boolean;
    drag?: PlanDrag;
    onOpen: (item: KnowledgeItem) => void;
}) {
    const { fields } = item;
    const stage = plannerStatus(item);
    const mediaCount = fields.media?.length ?? 0;
    return (
        <li>
            <button
                type="button"
                {...drag?.source(item)}
                className={cx(
                    'flex w-full min-w-0 flex-col gap-2 rounded-md p-3 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&[draggable=true]]:cursor-grab',
                    compact
                        ? 'border bg-card'
                        : '@xl/planner:flex-row @xl/planner:items-center',
                )}
                onClick={() => onOpen(item)}
            >
                <span
                    className={cx(
                        'shrink-0 text-xs tabular-nums text-muted-foreground',
                        !compact && '@xl/planner:w-28',
                    )}
                >
                    {plannerDateLabel(fields.plannedDate)}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                    <span className="block font-medium [overflow-wrap:anywhere]">
                        {item.title}
                    </span>
                    <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {[
                            fields.channels?.join(', '),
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
                {!compact && (
                    <Chip color={stage.color} variant="soft" size="sm">
                        {stage.label}
                    </Chip>
                )}
            </button>
        </li>
    );
}
