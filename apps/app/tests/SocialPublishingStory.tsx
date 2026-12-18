import type { SelectSocialPost } from '@gredice/storage';
import type { SocialPublishTarget } from '../app/(actions)/socialPublishPayload';
import {
    createPlan,
    planHandoff,
} from '../app/admin/social-planner/socialPlannerModel';
import {
    type PublishingAccount,
    type PublishingQuery,
    publishingFeed,
} from '../app/admin/social-publishing/publishingModel';
import { SocialPublishingWorkspace } from '../app/admin/social-publishing/SocialPublishingWorkspace';
import { socialPostProgress } from '../src/social/socialPublishingProgress';

export const account: PublishingAccount = {
    id: 1,
    provider: 'tiktok',
    providerAccountKey: 'gredice',
    label: 'Gredice',
    handle: '@gredice',
    status: 'active',
    defaultDestination: '@gredice',
    allowedDestinations: null,
};
const date = new Date('2026-12-13T12:30:00Z');
export const post: SelectSocialPost = {
    id: 1,
    provider: 'tiktok',
    providerAccountKey: 'gredice',
    status: 'scheduled',
    destination: '@gredice',
    postType: 'video',
    body: 'Kako pripremamo gredice za zimu? 🌱',
    title: null,
    url: null,
    mediaUrls: [{ url: 'https://example.com/vrt.mp4', type: 'video' }],
    scheduledAt: date,
    createdAt: date,
    updatedAt: date,
    publishedAt: null,
    queuedAt: null,
    submittedAt: null,
    canceledAt: null,
    providerSubmissionId: null,
    providerPermalink: null,
    providerMetadata: null,
    failureCode: null,
    failureMessage: null,
    failureMetadata: null,
};

const story: SelectSocialPost = {
    ...post,
    provider: 'instagram',
    destination: `buffer:${'1'.repeat(24)}`,
    postType: 'story',
    body: 'Najava berbe',
};
const placementPosts: SelectSocialPost[] = [
    story,
    { ...story, id: 2, postType: 'video', body: 'Kako beremo salatu' },
    {
        ...story,
        id: 3,
        status: 'published',
        body: 'Jutarnja berba',
        scheduledAt: null,
        publishedAt: date,
    },
    {
        ...story,
        id: 4,
        status: 'submitted',
        body: 'Večernja berba',
        scheduledAt: null,
        submittedAt: date,
    },
];

function storyHandoff() {
    return planHandoff(
        {
            ...createPlan('marketing'),
            id: 'plan',
            version: 3,
            title: 'Plan berbe',
            body: 'Privatne bilješke',
            fields: {
                status: 'review',
                publishingFormat: 'story',
                channels: ['Instagram', 'Facebook', 'TikTok'],
                caption: 'Berba iz planera',
                media: ['private-photo'],
            },
            trashedAt: null,
            updatedAt: date,
            updatedBy: 'editor',
        },
        true,
        'all',
        '3',
    );
}

export function SocialPublishingStory({
    mode = 'empty',
}: {
    mode?:
        | 'failed'
        | 'empty'
        | 'queue'
        | 'plan'
        | 'manual'
        | 'multiple'
        | 'all'
        | 'storyQueue'
        | 'feedQueue'
        | 'reelSent'
        | 'storySent'
        | 'storyPlan'
        | 'buffer';
}) {
    const filtered =
        mode === 'storyQueue' || mode === 'feedQueue' || mode === 'storySent';
    const query: PublishingQuery = filtered
        ? {
              account: '2',
              kind: mode === 'feedQueue' ? 'feed' : 'story',
              view: mode === 'storySent' ? 'sent' : 'queue',
          }
        : mode === 'reelSent'
          ? { view: 'sent' }
          : mode === 'failed'
            ? { view: 'failed' }
            : {};
    const accounts: PublishingAccount[] =
        mode === 'manual'
            ? []
            : mode === 'multiple' || mode === 'all'
              ? [
                    account,
                    {
                        ...account,
                        label: 'Vrt',
                        id: 2,
                        provider: 'facebook',
                        defaultDestination: '12345',
                    },
                ]
              : [account];
    if (
        mode === 'buffer' ||
        mode === 'failed' ||
        filtered ||
        mode === 'storyPlan'
    ) {
        for (const [index, provider] of (
            ['instagram', 'facebook'] as const
        ).entries()) {
            const destination = `buffer:${String(index + 1).repeat(24)}`;
            accounts.push({
                ...account,
                id: index + 2,
                provider,
                allowedDestinations: [destination],
                defaultDestination: destination,
            });
        }
    }
    const posts: SelectSocialPost[] =
        mode === 'queue'
            ? [
                  post,
                  {
                      ...post,
                      id: 2,
                      status: 'failed',
                      failureMessage: 'Greška',
                  },
                  {
                      ...post,
                      id: 3,
                      scheduledAt: new Date('2026-12-14T08:15:00Z'),
                      body: 'Koje povrće beremo u prosincu?',
                      mediaUrls: [],
                      postType: 'image',
                  },
              ]
            : mode === 'failed'
              ? [
                    {
                        ...story,
                        id: 12,
                        status: 'failed',
                        failureCode: 'auth_failed',
                    },
                    {
                        ...story,
                        id: 13,
                        status: 'failed',
                        failureCode: 'provider_unavailable',
                        body: 'Nepotvrđeno slanje',
                    },
                ]
              : filtered
                ? placementPosts
                : [];
    if (mode === 'reelSent') {
        posts.push({
            ...post,
            provider: 'facebook',
            destination: '12345',
            postType: 'reel',
            status: 'published',
            providerSubmissionId: '1234567890123456',
            providerMetadata: { submittedAs: 'reel' },
            publishedAt: date,
        });
    }
    return (
        <div className="p-4">
            <SocialPublishingWorkspace
                accounts={accounts}
                feed={publishingFeed(accounts, posts, query)}
                handoff={
                    mode === 'all'
                        ? {
                              provider: 'tiktok',
                              providers: ['tiktok', 'facebook'],
                              postType: 'image',
                              caption: 'Iz planera',
                          }
                        : mode === 'plan'
                          ? {
                                provider: 'instagram',
                                postType: 'image',
                                caption: 'Iz planera',
                            }
                          : mode === 'storyPlan'
                            ? storyHandoff()
                            : null
                }
                publishAction={async (_, data) => {
                    const targets: SocialPublishTarget[] = JSON.parse(
                        String(data.get('targets')),
                    );
                    document.documentElement.dataset.post = JSON.stringify({
                        ...Object.fromEntries(data),
                        targets,
                    });
                    if (data.get('body') === 'U pozadini') {
                        return {
                            ok: true,
                            message: 'Prihvaćeno za slanje',
                            progress: targets.map((target, i) =>
                                socialPostProgress({
                                    ...story,
                                    id: i + 11,
                                    status: 'queued',
                                    scheduledAt: null,
                                    postType: target.postType,
                                }),
                            ),
                        };
                    }
                    if (
                        data.get('body') === 'Objava i Story' &&
                        targets.length > 1
                    )
                        return {
                            ok: false,
                            message: 'Djelomično poslano.',
                            results: targets.map(({ id, postType }) => ({
                                id,
                                ok: postType !== 'story',
                                message:
                                    postType === 'story'
                                        ? 'Provjeri Story.'
                                        : 'Poslano.',
                            })),
                        };
                    if (data.get('body') === 'Djelomično' && targets.length > 1)
                        return {
                            ok: false,
                            message: 'Djelomično poslano.',
                            results: targets.map(({ id, provider }) => ({
                                id,
                                ok: provider === 'tiktok',
                                message:
                                    provider === 'tiktok'
                                        ? 'Poslano.'
                                        : 'Provjeri odredište.',
                            })),
                        };
                    if (data.get('body') === 'Nepoznato')
                        throw new Error('Prekid veze');
                    return data.get('body') === 'Greška'
                        ? { ok: false, message: 'Provjeri sadržaj.' }
                        : { ok: true, message: 'Objava je spremljena.' };
                }}
                changeSchedule={async (change) => {
                    document.documentElement.dataset.schedule =
                        JSON.stringify(change);
                    return { ok: true, message: 'Spremljeno.' };
                }}
                processQueueAction={async () => ({
                    ok: true,
                    message: 'Red je obrađen.',
                    processed: 1,
                    failed: 0,
                })}
            />
        </div>
    );
}
