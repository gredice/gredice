import { isAbsoluteUrl, validateHostedImageUrl } from '@gredice/js/urls';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Chip, type ColorPaletteProp } from '@gredice/ui/Chip';
import { Copy, ExternalLink, Paperclip, Play } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import {
    getSocialProviderDefinition,
    socialPostTypeLabels,
} from '../../../src/social/providers/definitions';
import type { changeSocialPostScheduleAction } from '../../(actions)/socialPublishActions';
import { SocialPlanFormat } from '../social-planner/SocialPlanFormat';
import { PublishingAvatar } from './PublishingAvatar';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import type { PublishingAccount, PublishingPost } from './publishingModel';
import { SocialPostScheduleMenu } from './SocialPostScheduleMenu';
import { SocialStoryExpiry } from './SocialStoryExpiry';

const postStatuses = {
    created: { label: 'Kreirano', color: 'neutral' },
    queued: { label: 'U redu', color: 'warning' },
    scheduled: { label: 'Zakazano', color: 'info' },
    submitting: { label: 'Slanje', color: 'warning' },
    submitted: { label: 'Čeka potvrdu', color: 'info' },
    published: { label: 'Objavljeno', color: 'success' },
    failed: { label: 'Neuspjelo', color: 'error' },
    canceled: { label: 'Otkazano', color: 'neutral' },
} satisfies Record<
    PublishingPost['status'],
    { label: string; color: ColorPaletteProp }
>;

function mediaLink(item: unknown) {
    if (
        !item ||
        typeof item !== 'object' ||
        !('url' in item) ||
        typeof item.url !== 'string' ||
        !isAbsoluteUrl(item.url)
    )
        return null;
    return { url: item.url, video: 'type' in item && item.type === 'video' };
}

export function SocialPostCard({
    post,
    account,
    onCopy,
    changeSchedule,
}: {
    post: PublishingPost;
    account?: PublishingAccount;
    onCopy?: (post: PublishingPost) => void;
    changeSchedule?: typeof changeSocialPostScheduleAction;
}) {
    const status = postStatuses[post.status];
    const provider = getSocialProviderDefinition(post.provider);
    const media = Array.isArray(post.mediaUrls) ? post.mediaUrls : [];
    const first = mediaLink(media[0]);
    const story = post.postType === 'story';
    return (
        <Card className="@container/post min-w-0 rounded-xl p-0 text-sm wrap-anywhere">
            <div className="flex items-start gap-3 p-3 @sm/post:gap-5 @sm/post:p-4">
                <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {account ? (
                            <PublishingAvatar
                                provider={post.provider}
                                compact
                            />
                        ) : (
                            <PublishingProviderIcon
                                provider={post.provider}
                                className="size-8 shrink-0"
                            />
                        )}
                        <div className="min-w-0 flex-[1_1_6rem]">
                            <p className="font-semibold">
                                {account?.label ?? post.providerAccountKey}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {provider?.label ?? post.provider}
                                {account &&
                                    account.label !== post.providerAccountKey &&
                                    ` · ${post.providerAccountKey}`}
                            </p>
                        </div>
                        <Chip size="sm" color={status.color} variant="soft">
                            {status.label}
                        </Chip>
                    </div>
                    {post.storyExpiresAt && (
                        <SocialStoryExpiry expiresAt={post.storyExpiresAt} />
                    )}
                    {post.title && <p className="font-medium">{post.title}</p>}
                    {post.body && (
                        <p className="max-h-48 overflow-y-auto whitespace-pre-wrap">
                            {post.body}
                        </p>
                    )}
                    {post.url && isAbsoluteUrl(post.url) && (
                        <a
                            href={post.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-green-700 underline-offset-2 hover:underline dark:text-green-400"
                        >
                            {post.url}
                        </a>
                    )}
                </div>
                {first && (
                    <a
                        href={first.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={
                            first.video ? 'Otvori video' : 'Otvori sliku'
                        }
                        className={cx(
                            'relative grid shrink-0 place-items-center overflow-hidden rounded-lg border bg-linear-to-br from-emerald-800 via-teal-950 to-slate-950 text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring',
                            story
                                ? 'aspect-9/16 w-14 @sm/post:w-20 @xl/post:w-24'
                                : 'size-16 @sm/post:size-28 @xl/post:size-36',
                        )}
                    >
                        {first.video ? (
                            <Play
                                aria-hidden
                                className="size-9 rounded-full border border-white/40 bg-white/10 p-2"
                            />
                        ) : validateHostedImageUrl(first.url) ? (
                            <Paperclip aria-hidden className="size-6" />
                        ) : (
                            <Image
                                src={first.url}
                                alt=""
                                unoptimized
                                fill
                                className="object-cover"
                            />
                        )}
                    </a>
                )}
            </div>
            {post.failureMessage && (
                <p className="px-3 pb-3 text-red-700 dark:text-red-300 @sm/post:px-4">
                    {post.failureMessage}
                </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-3 py-2.5 text-xs text-muted-foreground @sm/post:px-4">
                <SocialPlanFormat format={story ? 'story' : 'feed'} />
                {!story && <span>{socialPostTypeLabels[post.postType]}</span>}
                {media.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                        <Paperclip aria-hidden className="size-3.5" />
                        <span className="sr-only">Broj medija</span>
                        {media.length}
                    </span>
                )}
                <span className="min-w-0 flex-[1_1_6rem]">
                    <span className="sr-only">Odredište </span>
                    {post.destination}
                </span>
                {onCopy && (
                    <Button
                        type="button"
                        size="xs"
                        variant="plain"
                        title="Kopiraj u novu objavu"
                        startDecorator={
                            <Copy aria-hidden className="size-3.5" />
                        }
                        onClick={() => onCopy(post)}
                    >
                        Kopiraj
                    </Button>
                )}
                {post.providerPermalink &&
                    isAbsoluteUrl(post.providerPermalink) && (
                        <Button
                            href={post.providerPermalink}
                            target="_blank"
                            rel="noreferrer"
                            navigation="document"
                            size="xs"
                            variant="outlined"
                            endDecorator={
                                <ExternalLink
                                    aria-hidden
                                    className="size-3.5"
                                />
                            }
                        >
                            Otvori objavu
                        </Button>
                    )}
                {changeSchedule &&
                    (post.status === 'scheduled' ||
                        post.status === 'queued') && (
                        <SocialPostScheduleMenu
                            post={post}
                            changeSchedule={changeSchedule}
                        />
                    )}
            </div>
        </Card>
    );
}
