import type { SocialPostType, SocialProvider } from '@gredice/storage';
import {
    Bookmark,
    Comment,
    Heart,
    Send,
    Share,
    ThumbsUp,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import {
    getSocialProviderDefinition,
    socialPostTypeLabels,
} from '../../../src/social/providers/definitions';
import { isVideo } from './composerModel';
import { PublishingAvatar } from './PublishingAvatar';
import { canPreviewMedia, SocialPreviewMedia } from './SocialPreviewMedia';
import { StoryOverlay } from './StoryOverlay';
import type { SocialFrame } from './socialFrame';

type PreviewProps = {
    provider: SocialProvider;
    label: string;
    handle: string;
    destination: string;
    postType: SocialPostType;
    title: string;
    body: string;
    url: string;
    mediaUrls: string[];
    frame?: SocialFrame;
};

// Scale the complete post, including its caption and controls, without
// changing the media crop or the layout dimensions observed on the next resize.
function fitPreview(article: HTMLElement) {
    const viewport = article.parentElement;
    if (!viewport) return;
    const observer = new ResizeObserver(() => {
        if (!article.offsetHeight) return;
        article.style.scale = String(
            Math.min(1, viewport.clientHeight / article.offsetHeight),
        );
    });
    observer.observe(viewport);
    observer.observe(article);
    return () => observer.disconnect();
}

export function SocialPostPreview({
    provider,
    label,
    handle,
    destination,
    postType,
    title,
    body,
    url,
    mediaUrls,
    frame,
}: PreviewProps) {
    const platform = getSocialProviderDefinition(provider)?.label ?? provider;
    if (postType === 'story') {
        const src = mediaUrls[0];
        const video = src && isVideo(src) && canPreviewMedia(src);
        const profile =
            handle && !handle.startsWith('buffer:') && !/^\d+$/.test(handle)
                ? handle
                : label || platform;
        return (
            <article
                ref={fitPreview}
                aria-label={`Pregled Storyja – ${platform}`}
                className="relative isolate mx-auto origin-top aspect-9/16 w-full min-w-0 max-w-[clamp(10rem,26dvh,15rem)] min-[900px]:max-w-[clamp(12rem,30dvh,15rem)] overflow-hidden rounded-3xl bg-black text-white shadow-md ring-1 ring-border"
            >
                <SocialPreviewMedia
                    urls={mediaUrls}
                    postType={postType}
                    frame={frame}
                    className="absolute inset-0"
                />
                {body && <StoryOverlay text={body} />}
                <div className="pointer-events-none absolute inset-x-0 top-0 space-y-3 bg-linear-to-b from-black/70 to-transparent p-3 pb-7">
                    <div
                        aria-hidden
                        className="h-0.5 overflow-hidden rounded-full bg-white/40"
                    >
                        <div className="h-full w-1/3 rounded-full bg-white" />
                    </div>
                    <div className="flex items-center gap-2.5 drop-shadow-sm">
                        <PublishingAvatar provider={provider} compact />
                        <span className="truncate text-xs font-semibold">
                            {profile}
                        </span>
                    </div>
                </div>
                <div
                    aria-hidden
                    className={cx(
                        'pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-3 bg-linear-to-t from-black/60 to-transparent p-3 pt-7',
                        video && 'from-black/25 pb-11 [&>span]:py-0.5',
                    )}
                >
                    <span className="min-w-0 flex-1 truncate rounded-full border border-white/65 px-3 py-1.5 text-xs">
                        Pošalji poruku
                    </span>
                    <Heart className="size-5 shrink-0" />
                </div>
            </article>
        );
    }
    const instagram = provider === 'instagram';
    const portraitFormat = provider === 'tiktok' || postType === 'reel';
    const portrait = portraitFormat && (!frame || frame.ratio === '9:16');
    const chat = provider === 'whatsapp';
    const reddit = provider === 'reddit';
    const photoTitle =
        provider === 'tiktok' &&
        (postType === 'image' || postType === 'carousel');
    const headline = reddit || photoTitle ? title : '';
    const caption =
        reddit && postType === 'link' ? '' : body || (headline ? '' : title);
    const link =
        !portraitFormat &&
        !instagram &&
        (!reddit || postType === 'link') &&
        (provider !== 'facebook' || postType === 'link' || postType === 'text')
            ? url
            : '';
    const showMedia =
        !reddit &&
        (mediaUrls.length > 0 || !['text', 'link'].includes(postType));
    const account = label || handle || platform;
    const subtitle =
        reddit && destination
            ? `r/${destination.replace(/^r\//i, '')}`
            : chat
              ? destination
              : handle;
    const identity = (
        <div className="flex min-w-0 items-center gap-2.5">
            <PublishingAvatar provider={provider} compact />
            <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{account}</p>
                <p
                    className={cx(
                        'truncate text-xs',
                        portrait ? 'text-white/85' : 'text-muted-foreground',
                    )}
                >
                    {platform}
                    {subtitle && subtitle !== account && ` · ${subtitle}`}
                </p>
            </div>
        </div>
    );
    const copy = (
        <div
            className={cx(
                'pointer-events-auto min-w-0 space-y-1 overflow-y-auto whitespace-pre-wrap wrap-anywhere',
                portrait ? 'max-h-20' : 'max-h-32',
            )}
        >
            {headline && <p className="font-semibold">{headline}</p>}
            {caption && <p>{caption}</p>}
            {link && <p className="text-blue-700 dark:text-blue-300">{link}</p>}
            {!headline && !caption && !link && !mediaUrls.length && (
                <p
                    className={
                        portrait ? 'text-white/70' : 'text-muted-foreground'
                    }
                >
                    Tekst objave
                </p>
            )}
        </div>
    );
    const actions = (
        <div
            aria-hidden
            className={cx(
                'flex gap-4 [&>svg]:size-[18px]',
                portrait && 'flex-col drop-shadow-md',
            )}
        >
            {provider === 'facebook' || provider === 'linkedin' ? (
                <ThumbsUp />
            ) : (
                <Heart />
            )}
            <Comment />
            {instagram ? <Send /> : <Share />}
            {(instagram || portrait) && <Bookmark className="ml-auto" />}
        </div>
    );
    const media = showMedia && (
        <SocialPreviewMedia
            urls={mediaUrls}
            postType={postType}
            frame={frame}
            className={
                portrait
                    ? 'absolute inset-0'
                    : instagram
                      ? 'aspect-square'
                      : 'aspect-video'
            }
        />
    );
    return (
        <article
            ref={fitPreview}
            aria-label={`Pregled objave – ${platform}`}
            className={cx(
                'mx-auto w-full min-w-0 origin-top overflow-hidden rounded-2xl border bg-card text-sm text-card-foreground shadow-sm',
                !portrait &&
                    showMedia &&
                    'max-[900px]:max-w-[clamp(12rem,34dvh,23rem)]',
                portrait &&
                    'relative isolate aspect-9/16 max-w-[clamp(12rem,30dvh,16rem)] rounded-3xl border-black/10 bg-black text-white shadow-md',
            )}
        >
            {portrait ? (
                <>
                    {media}
                    <div className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-black/50 to-transparent p-3 pb-8 text-xs font-medium">
                        {platform} · {socialPostTypeLabels[postType]}
                    </div>
                    <div
                        className={cx(
                            'pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-2 bg-linear-to-t from-black/90 via-black/55 to-transparent p-3 pt-10',
                            mediaUrls.length > 0 &&
                                (postType === 'video' || postType === 'reel') &&
                                'pb-14',
                        )}
                    >
                        <div className="min-w-0 flex-1 space-y-2 text-xs">
                            {identity}
                            {copy}
                        </div>
                        {actions}
                    </div>
                </>
            ) : (
                <>
                    <div className="p-3">{identity}</div>
                    {instagram || chat ? (
                        <div
                            className={cx(
                                chat &&
                                    'bg-emerald-50 p-3 dark:bg-emerald-950/40',
                            )}
                        >
                            <div
                                className={cx(
                                    chat &&
                                        'ml-auto min-w-0 max-w-[90%] overflow-hidden rounded-xl rounded-tr-none bg-green-100 dark:bg-teal-900',
                                    chat && !media && 'w-fit',
                                )}
                            >
                                {media}
                                <div className="space-y-2.5 p-3">
                                    {instagram && actions}
                                    {copy}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="px-3 pb-3">{copy}</div>
                            {media}
                            {!reddit && provider !== 'google_business' && (
                                <div className="border-t p-3 text-muted-foreground">
                                    {actions}
                                </div>
                            )}
                        </>
                    )}
                </>
            )}
        </article>
    );
}
