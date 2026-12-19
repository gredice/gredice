import type { SelectSocialAccount, SelectSocialPost } from '@gredice/storage';
import { instagramProcessing } from '@gredice/storage/instagramProcessing';
import type { ColorPaletteProp } from '@gredice/ui/Chip';
import { KnownPages } from '../../../src/KnownPages';
import type { PostPlacement } from '../../../src/social/publishingFormats';
import { socialPostProgress } from '../../../src/social/socialPublishingProgress';

export type PublishingQuery = {
    account?: string | string[];
    view?: string | string[];
    kind?: string | string[];
    page?: string | string[];
    post?: string | string[];
};

export function publishingAccount({
    id,
    provider,
    providerAccountKey,
    label,
    handle,
    status,
    defaultDestination,
    allowedDestinations,
}: SelectSocialAccount) {
    return {
        id,
        provider,
        providerAccountKey,
        label,
        handle,
        status,
        defaultDestination,
        allowedDestinations,
    };
}

export type PublishingAccount = ReturnType<typeof publishingAccount>;

export function effectivePostType(post: SelectSocialPost) {
    // Older direct Facebook requests for a Story were published as page videos.
    const metadata = post.providerMetadata;
    if (
        post.provider === 'facebook' &&
        post.postType === 'story' &&
        metadata &&
        typeof metadata === 'object' &&
        'submittedAs' in metadata &&
        metadata.submittedAs === 'page_video'
    )
        return 'video';
    return post.postType;
}

// Keep provider responses, credential references and failure metadata on the server.
function publishingPost(post: SelectSocialPost) {
    const postType = effectivePostType(post);
    return {
        ...socialPostProgress(post),
        postType,
        title: post.title,
        body: post.body,
        url: post.url,
        mediaUrls: post.mediaUrls,
        time: postTime(post),
        storyExpiresAt:
            postType === 'story' &&
            post.status === 'published' &&
            post.publishedAt &&
            Number.isFinite(post.publishedAt.getTime())
                ? new Date(post.publishedAt.getTime() + 24 * 60 * 60 * 1000)
                : null,
    };
}

export type PublishingPost = ReturnType<typeof publishingPost>;

export const mediaProcessingStatus = {
    label: 'Obrada medija',
    color: 'info',
} as const;

export const postStatuses = {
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

const views = [
    { key: 'queue', label: 'Red objava', empty: 'Red objava je prazan' },
    { key: 'history', label: 'Sve', empty: 'Još nema objava u povijesti' },
    { key: 'sent', label: 'Poslano', empty: 'Još nema poslanih objava' },
    { key: 'failed', label: 'Neuspjelo', empty: 'Nema neuspjelih objava' },
    { key: 'all', label: 'Sve s redom', empty: 'Još nema objava' },
] as const;

type View = (typeof views)[number]['key'];
type Kind = 'all' | PostPlacement;

function postView(status: SelectSocialPost['status']) {
    switch (status) {
        case 'created':
        case 'queued':
        case 'scheduled':
        case 'submitting':
            return 'queue';
        case 'submitted':
        case 'published':
            return 'sent';
        case 'failed':
            return 'failed';
        case 'canceled':
            return 'canceled';
    }
}

export function postTime(post: SelectSocialPost) {
    switch (post.status) {
        case 'published':
            return post.publishedAt ?? post.submittedAt ?? post.updatedAt;
        case 'submitted':
            return post.submittedAt ?? post.updatedAt;
        case 'submitting': {
            const upload = instagramProcessing(post);
            return upload ? new Date(upload.startedAt) : post.updatedAt;
        }
        case 'failed':
            return post.updatedAt;
        case 'canceled':
            return post.canceledAt ?? post.updatedAt;
        case 'scheduled':
            return post.scheduledAt ?? post.createdAt;
        default:
            return post.queuedAt ?? post.createdAt;
    }
}

export function publishingHref(
    accountId: number | undefined,
    view: View,
    kind: Kind,
    page = 1,
) {
    const params = new URLSearchParams({
        account: accountId?.toString() ?? 'all',
        view,
    });
    if (kind !== 'all') params.set('kind', kind);
    if (page > 1) params.set('page', String(page));
    return `${KnownPages.SocialPublishing}?${params}`;
}

export function belongsToAccount(
    post: Pick<PublishingPost, 'provider' | 'providerAccountKey'>,
    account: PublishingAccount,
) {
    return (
        post.provider === account.provider &&
        post.providerAccountKey === account.providerAccountKey
    );
}

export function publishingCounts(posts: SelectSocialPost[]) {
    const counts = { queue: 0, sent: 0, failed: 0, canceled: 0 };
    for (const post of posts) counts[postView(post.status)]++;
    return {
        queue: counts.queue,
        sent: counts.sent,
        failed: counts.failed,
        history: posts.length - counts.queue,
        all: posts.length,
    };
}

export type WorkspaceCounts = Pick<
    ReturnType<typeof publishingCounts>,
    'queue' | 'failed'
>;

export type PublishingFeed = ReturnType<typeof publishingFeed>;

const pageSize = 20;

export function publishingFeed(
    accounts: PublishingAccount[],
    posts: SelectSocialPost[],
    query: PublishingQuery,
) {
    const view = views.find(({ key }) => key === query.view) ?? views[0];
    const account =
        query.account === undefined &&
        accounts.length === 1 &&
        posts.every((post) => belongsToAccount(post, accounts[0]))
            ? accounts[0]
            : accounts.find(({ id }) => String(id) === query.account);
    const kind: Kind =
        query.kind === 'feed' || query.kind === 'story' ? query.kind : 'all';
    const channelPosts = posts.filter((post) => {
        if (account && !belongsToAccount(post, account)) return false;
        if (kind === 'all') return true;
        const placement =
            effectivePostType(post) === 'story' ? 'story' : 'feed';
        return kind === placement;
    });
    const counts = publishingCounts(channelPosts);
    // 'all' still locates calendar links even when a delivery changes status.
    const matching = channelPosts.filter((post) => {
        if (view.key === 'all') return true;
        const group = postView(post.status);
        return view.key === 'history' ? group !== 'queue' : group === view.key;
    });
    const direction = view.key === 'queue' ? 1 : -1;
    const pages = Math.ceil(matching.length / pageSize);
    const ordered = matching.toSorted(
        (a, b) =>
            direction *
            (postTime(a).getTime() - postTime(b).getTime() || a.id - b.id),
    );
    // A planner link should still find the post after newer deliveries move it
    // to another page.
    const index =
        typeof query.post === 'string'
            ? ordered.findIndex((post) => String(post.id) === query.post)
            : -1;
    const requestedPage =
        index >= 0
            ? Math.floor(index / pageSize) + 1
            : typeof query.page === 'string'
              ? Number(query.page)
              : 1;
    const page = Number.isSafeInteger(requestedPage)
        ? Math.max(1, Math.min(requestedPage, pages))
        : 1;
    return {
        account,
        view,
        kind,
        counts,
        tabs: views.map(({ key, label }) => ({
            key,
            label,
            count: counts[key],
            href: publishingHref(account?.id, key, kind),
        })),
        page,
        pages,
        posts: ordered
            .slice((page - 1) * pageSize, page * pageSize)
            .map(publishingPost),
    };
}
