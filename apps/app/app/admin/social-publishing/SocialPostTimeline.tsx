import { Button } from '@gredice/ui/Button';
import type { changeSocialPostScheduleAction } from '../../(actions)/socialPublishActions';
import {
    belongsToAccount,
    type PublishingAccount,
    type PublishingFeed,
    type PublishingPost,
    publishingHref,
} from './publishingModel';
import { SocialPostCard } from './SocialPostCard';

const day = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'full',
    timeZone: 'Europe/Zagreb',
});
const clock = new Intl.DateTimeFormat('hr-HR', {
    timeStyle: 'short',
    timeZone: 'Europe/Zagreb',
});

export function SocialPostTimeline({
    accounts,
    feed,
    onCopy,
    changeSchedule,
}: {
    accounts: PublishingAccount[];
    feed: PublishingFeed;
    onCopy: (post: PublishingPost) => void;
    changeSchedule: typeof changeSocialPostScheduleAction;
}) {
    const { account, view, page, pages, posts } = feed;
    const days = Map.groupBy(posts, (post) => day.format(post.time));
    return (
        <div className="mx-auto max-w-3xl space-y-8 py-6">
            {Array.from(days, ([date, rows]) => (
                <section key={date} className="space-y-4">
                    <h2 className="text-sm font-semibold first-letter:uppercase">
                        {date}
                    </h2>
                    <ul className="space-y-4">
                        {rows.map((post) => {
                            const { time } = post;
                            return (
                                <li
                                    key={post.id}
                                    id={`post-${post.id}`}
                                    className="grid scroll-mt-24 gap-1.5 rounded-xl target:ring-2 target:ring-brand target:ring-offset-4 @lg/publishing:grid-cols-[4rem_minmax(0,1fr)] @lg/publishing:gap-4"
                                >
                                    <time
                                        dateTime={time.toISOString()}
                                        className="text-sm font-medium tabular-nums text-muted-foreground @lg/publishing:pt-4"
                                    >
                                        {clock.format(time)}
                                    </time>
                                    <SocialPostCard
                                        post={post}
                                        onCopy={onCopy}
                                        changeSchedule={changeSchedule}
                                        account={accounts.find((item) =>
                                            belongsToAccount(post, item),
                                        )}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ))}
            {pages > 1 && (
                <nav
                    aria-label="Stranice objava"
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                    <span className="text-muted-foreground">
                        {page} / {pages}
                    </span>
                    <div className="flex gap-2">
                        {page > 1 && (
                            <Button
                                href={publishingHref(
                                    account?.id,
                                    view.key,
                                    feed.kind,
                                    page - 1,
                                )}
                                size="sm"
                                variant="outlined"
                            >
                                Prethodna
                            </Button>
                        )}
                        {page < pages && (
                            <Button
                                href={publishingHref(
                                    account?.id,
                                    view.key,
                                    feed.kind,
                                    page + 1,
                                )}
                                size="sm"
                                variant="outlined"
                            >
                                Sljedeća
                            </Button>
                        )}
                    </div>
                </nav>
            )}
        </div>
    );
}
