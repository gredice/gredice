import { Chip } from '@gredice/ui/Chip';
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import { publishingFormatLabels } from '../../../src/social/publishingFormats';
import { PublishingProviderIcon } from '../social-publishing/PublishingProviderIcon';
import { SocialPlanFormat } from './SocialPlanFormat';
import {
    type PlannerPost,
    planFormat,
    plannerDateLabel,
    plannerPostHref,
    plannerStatus,
} from './socialPlannerModel';

export function SocialPlannerPostGroup({
    title,
    deliveries,
    calendar,
}: {
    title: string;
    deliveries: PlannerPost[];
    calendar?: boolean;
}) {
    const { fields } = deliveries[0];
    const format = planFormat(fields);
    const shared = deliveries.every(
        (post) => post.fields.status === fields.status,
    )
        ? plannerStatus(deliveries[0])
        : null;
    return (
        <article
            aria-label={title}
            className={cx(
                'min-w-0 space-y-1 rounded-md p-1.5 text-xs',
                calendar && 'bg-muted',
            )}
        >
            <div
                className={cx(
                    'line-clamp-2 font-medium wrap-anywhere',
                    !calendar && 'text-sm',
                )}
            >
                {title}
            </div>
            <div className="flex flex-wrap items-center gap-1">
                {!calendar && (
                    <span className="text-muted-foreground">
                        {plannerDateLabel(fields.plannedDate)}
                    </span>
                )}
                <SocialPlanFormat format={format} />
                {shared && (
                    <Chip
                        size="sm"
                        variant="soft"
                        color={shared.color}
                        className="whitespace-normal wrap-anywhere"
                    >
                        {shared.label}
                    </Chip>
                )}
            </div>
            {deliveries.map((post) => {
                const status = plannerStatus(post);
                const channel = post.fields.channels?.[0];
                const label = `${channel} · ${post.time} · ${status.label} · ${publishingFormatLabels[format]} · ${title}`;
                return (
                    <Link
                        key={post.id}
                        href={plannerPostHref(post)}
                        prefetch={false}
                        draggable={false}
                        title={label}
                        className="relative flex min-h-6 flex-wrap items-center gap-1 rounded tabular-nums hover:underline focus-visible:ring-2 focus-visible:ring-ring [@media(hover:none)]:min-h-11"
                    >
                        <span className="flex min-w-0 flex-auto items-center gap-1">
                            <PublishingProviderIcon
                                provider={post.provider}
                                className="size-4"
                            />
                            <span
                                className={cx(
                                    'truncate',
                                    calendar &&
                                        'sr-only @[60rem]/calendar:not-sr-only',
                                )}
                            >
                                {channel}
                            </span>
                            <span className="ml-auto">{post.time}</span>
                        </span>
                        {!shared && (
                            <Chip
                                size="sm"
                                variant="soft"
                                color={status.color}
                                className="whitespace-normal wrap-anywhere"
                            >
                                {status.label}
                            </Chip>
                        )}
                        <span className="sr-only">
                            {shared && `– ${shared.label} `}–{' '}
                            {publishingFormatLabels[format]} · {title}
                        </span>
                    </Link>
                );
            })}
        </article>
    );
}
