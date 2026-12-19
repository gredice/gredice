import { isAbsoluteUrl } from '@gredice/js/urls';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Close,
    Down,
    ExternalLink,
    LoaderSpinner,
    Send,
    Success,
    Up,
    Warning,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { getSocialProviderDefinition } from '../../../src/social/providers/definitions';
import type { SocialPostProgress } from '../../../src/social/socialPublishingProgress';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import { publishingHref } from './publishingModel';
import { SocialPostRetry } from './SocialPostRetry';
import {
    SocialConfirmationNotice,
    SocialPostStatusChip,
} from './SocialPostStatusChip';

export default function SocialPublishingProgressPanel({
    posts,
    remaining,
    error,
    delayed,
    refreshing,
    onRefresh,
    onDismiss,
}: {
    posts: SocialPostProgress[];
    remaining: number;
    error: boolean;
    delayed: boolean;
    refreshing: boolean;
    onRefresh: () => void;
    onDismiss: () => void;
}) {
    const [expanded, setExpanded] = useState(true);
    const failed = posts.filter((post) => post.status === 'failed').length;
    const published = posts.filter(
        (post) => post.status === 'published',
    ).length;
    const delivered = posts.filter(
        (post) => post.provider === 'whatsapp' && post.status === 'published',
    ).length;
    const processing = posts.filter((post) => post.mediaProcessing).length;
    const pending = posts.filter(
        (post) => post.status === 'submitted' && post.nextCheckAt,
    ).length;
    const manual = posts.filter(
        (post) => post.status === 'submitted' && !post.nextCheckAt,
    ).length;
    const waiting = delayed && remaining > 0;
    const Icon =
        error || failed || waiting
            ? Warning
            : remaining || processing || !posts.length
              ? LoaderSpinner
              : published === posts.length
                ? Success
                : Send;
    const Toggle = expanded ? Down : Up;
    const summary = [
        remaining && `U obradi · ${remaining}`,
        processing && `Obrada medija · ${processing}`,
        published - delivered && `Objavljeno · ${published - delivered}`,
        delivered && `Dostavljeno · ${delivered}`,
        pending && `Čeka potvrdu · ${pending}`,
        manual && `Poslano · ${manual}`,
        failed && `Provjeri · ${failed}`,
    ]
        .filter(Boolean)
        .join('   ');
    return (
        <section
            aria-label="Slanje objava"
            className="ph-no-capture fixed right-3 bottom-3 z-40 w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border bg-card text-sm text-card-foreground shadow-lg sm:right-5 sm:bottom-5"
        >
            <div className="flex items-center gap-1 px-2">
                <button
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-3 text-left"
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                >
                    <Icon
                        aria-hidden
                        className={cx(
                            'size-5 shrink-0',
                            Icon === LoaderSpinner &&
                                'motion-safe:animate-spin',
                            Icon === Warning ? 'text-amber-600' : 'text-brand',
                        )}
                    />
                    <span
                        className="min-w-0 flex-1"
                        aria-live="polite"
                        aria-atomic="true"
                    >
                        <span className="block font-semibold">
                            {error
                                ? 'Status nije dostupan'
                                : !posts.length
                                  ? 'Provjera statusa…'
                                  : waiting
                                    ? 'Slanje traje dulje'
                                    : remaining || processing
                                      ? 'Prihvaćeno za slanje'
                                      : 'Rezultati slanja'}
                        </span>
                        {summary && (
                            <span className="block text-xs whitespace-pre-wrap text-muted-foreground tabular-nums">
                                {summary}
                            </span>
                        )}
                    </span>
                    <span className="sr-only">
                        {expanded ? 'Sažmi prikaz' : 'Proširi prikaz'}
                    </span>
                    <Toggle className="size-4 shrink-0" aria-hidden />
                </button>
                {(!remaining || waiting || error) && (
                    <IconButton
                        title="Zatvori rezultate slanja"
                        size="sm"
                        onClick={onDismiss}
                    >
                        <Close aria-hidden className="size-4" />
                    </IconButton>
                )}
            </div>
            {expanded && (
                <>
                    <ul className="max-h-[45dvh] divide-y overflow-y-auto overscroll-contain border-y">
                        {posts.map((post) => (
                            <li
                                key={post.id}
                                className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-3 wrap-anywhere"
                            >
                                <PublishingProviderIcon
                                    provider={post.provider}
                                />
                                <div className="min-w-0 flex-[1_1_9rem]">
                                    <p className="font-medium">
                                        {
                                            getSocialProviderDefinition(
                                                post.provider,
                                            )?.label
                                        }{' '}
                                        ·{' '}
                                        {post.postType === 'story'
                                            ? 'Story'
                                            : 'Objava'}
                                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                            #{post.id}
                                        </span>
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {post.providerAccountKey} ·{' '}
                                        {post.destination}
                                    </p>
                                </div>
                                <SocialPostStatusChip post={post} />
                                {post.status === 'published' &&
                                    post.providerPermalink &&
                                    isAbsoluteUrl(post.providerPermalink) && (
                                        <IconButton
                                            href={post.providerPermalink}
                                            target="_blank"
                                            rel="noreferrer"
                                            navigation="document"
                                            title="Otvori objavu"
                                            size="xs"
                                        >
                                            <ExternalLink
                                                aria-hidden
                                                className="size-4"
                                            />
                                        </IconButton>
                                    )}
                                <SocialConfirmationNotice post={post} />
                                {post.failureMessage && (
                                    <p className="w-full text-xs text-red-700 dark:text-red-300">
                                        {post.failureMessage}
                                    </p>
                                )}
                                {!error && <SocialPostRetry post={post} />}
                            </li>
                        ))}
                    </ul>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                        {(error || waiting) && (
                            <p role="alert" className="w-full text-xs">
                                {processing && !remaining
                                    ? 'Osvježi status prije novog slanja. Zatvaranje ovog prikaza neće prekinuti obradu.'
                                    : 'Provjeri status na kanalu prije novog slanja.'}
                            </p>
                        )}
                        <Button
                            variant="plain"
                            size="xs"
                            href={publishingHref(undefined, 'all', 'all')}
                        >
                            Sve objave
                        </Button>
                        {(error || waiting || !!processing || !!pending) && (
                            <Button
                                variant="outlined"
                                size="xs"
                                loading={refreshing}
                                disabled={refreshing}
                                onClick={onRefresh}
                            >
                                Osvježi status
                            </Button>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
