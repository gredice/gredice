import type { SelectSocialAccount, SelectSocialPost } from '@gredice/storage';
import { KnownPages } from '../../../src/KnownPages';

export type PublishingQuery = {
    account?: string | string[];
    view?: string | string[];
    page?: string | string[];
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

// Keep provider responses, credential references and failure metadata on the server.
function publishingPost(post: SelectSocialPost) {
    return {
        id: post.id,
        provider: post.provider,
        providerAccountKey: post.providerAccountKey,
        status: post.status,
        postType: post.postType,
        destination: post.destination,
        title: post.title,
        body: post.body,
        url: post.url,
        mediaUrls: post.mediaUrls,
        failureMessage: post.failureMessage,
        providerPermalink: post.providerPermalink,
        time: postTime(post),
    };
}

export type PublishingPost = ReturnType<typeof publishingPost>;

const views = [
    { key: 'queue', label: 'Red objava', empty: 'Red objava je prazan' },
    { key: 'sent', label: 'Poslano', empty: 'Još nema poslanih objava' },
    { key: 'failed', label: 'Neuspjelo', empty: 'Nema neuspjelih objava' },
    { key: 'all', label: 'Sve', empty: 'Još nema objava' },
] as const;

type View = (typeof views)[number]['key'];

function postView(status: SelectSocialPost['status']): View {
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
            return 'all';
    }
}

function postTime(post: SelectSocialPost) {
    switch (post.status) {
        case 'published':
            return post.publishedAt ?? post.submittedAt ?? post.updatedAt;
        case 'submitted':
            return post.submittedAt ?? post.updatedAt;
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
    page = 1,
) {
    const params = new URLSearchParams({
        account: accountId?.toString() ?? 'all',
        view,
    });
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
    const channelPosts = account
        ? posts.filter((post) => belongsToAccount(post, account))
        : posts;
    const groups = Map.groupBy(channelPosts, (post) => postView(post.status));
    const matching =
        view.key === 'all' ? channelPosts : (groups.get(view.key) ?? []);
    const direction = view.key === 'queue' ? 1 : -1;
    const pages = Math.ceil(matching.length / pageSize);
    const requestedPage =
        typeof query.page === 'string' ? Number(query.page) : 1;
    const page = Number.isSafeInteger(requestedPage)
        ? Math.max(1, Math.min(requestedPage, pages))
        : 1;
    return {
        account,
        view,
        tabs: views.map(({ key, label }) => ({
            key,
            label,
            count:
                key === 'all'
                    ? channelPosts.length
                    : (groups.get(key)?.length ?? 0),
            href: publishingHref(account?.id, key),
        })),
        page,
        pages,
        posts: matching
            .toSorted(
                (a, b) =>
                    direction *
                    (postTime(a).getTime() - postTime(b).getTime() ||
                        a.id - b.id),
            )
            .slice((page - 1) * pageSize, page * pageSize)
            .map(publishingPost),
    };
}
