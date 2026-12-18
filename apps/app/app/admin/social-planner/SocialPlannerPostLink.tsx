import { Chip } from '@gredice/ui/Chip';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import { PublishingProviderIcon } from '../social-publishing/PublishingProviderIcon';
import { SocialPlanFormat } from './SocialPlanFormat';
import { SocialPlannerPostGroup } from './SocialPlannerPostGroup';
import {
    type CalendarPost,
    planFormat,
    plannerDateLabel,
    plannerPostHref,
    plannerStatus,
} from './socialPlannerModel';

export function SocialPlannerPostLink({
    post,
    calendar,
    compact,
}: {
    post: CalendarPost;
    calendar?: boolean;
    compact?: boolean;
}) {
    if (post.deliveries && post.deliveries.length > 1) {
        return (
            <SocialPlannerPostGroup
                title={post.title}
                deliveries={post.deliveries}
                calendar={calendar}
            />
        );
    }
    const status = plannerStatus(post);
    const channel = post.fields.channels?.[0];
    return (
        <Link
            href={plannerPostHref(post)}
            prefetch={false}
            draggable={false}
            title={`${channel} · ${post.time} · ${post.title}`}
            className={cx(
                'flex min-w-0 flex-col rounded-md hover:underline focus-visible:ring-2 focus-visible:ring-ring',
                calendar
                    ? 'gap-1 bg-muted p-1.5 text-xs'
                    : 'gap-2 p-1.5 text-sm hover:bg-muted',
                !calendar &&
                    !compact &&
                    '@xl/planner:flex-row @xl/planner:items-center',
            )}
        >
            <span className="flex min-w-0 items-center gap-1.5 text-xs tabular-nums">
                {!calendar && (
                    <span className="text-muted-foreground">
                        {plannerDateLabel(post.fields.plannedDate)}
                    </span>
                )}
                <PublishingProviderIcon
                    provider={post.provider}
                    className="size-4"
                />
                <span
                    className={cx(
                        'truncate',
                        calendar && 'sr-only @[60rem]/calendar:not-sr-only',
                    )}
                >
                    {channel}
                </span>
                <span className={calendar ? 'ml-auto' : undefined}>
                    {post.time}
                </span>
            </span>
            <span className="line-clamp-2 min-w-0 flex-1 font-medium wrap-anywhere">
                {post.title}
            </span>
            <span className="flex flex-wrap items-center gap-1">
                <SocialPlanFormat format={planFormat(post.fields)} />
                <Chip
                    size="sm"
                    variant="soft"
                    color={status.color}
                    className="whitespace-normal"
                >
                    {status.label}
                </Chip>
            </span>
        </Link>
    );
}
