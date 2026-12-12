import type { SelectSocialPost } from '@gredice/storage';
import {
    type PublishingAccount,
    publishingFeed,
} from '../app/admin/social-publishing/publishingModel';
import { SocialPublishingWorkspace } from '../app/admin/social-publishing/SocialPublishingWorkspace';

const account: PublishingAccount = {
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
const post: SelectSocialPost = {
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

export function SocialPublishingStory({
    mode = 'empty',
}: {
    mode?: 'empty' | 'queue' | 'plan' | 'manual' | 'multiple';
}) {
    const accounts: PublishingAccount[] =
        mode === 'manual'
            ? []
            : mode === 'multiple'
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
            : [];
    return (
        <div className="p-4">
            <SocialPublishingWorkspace
                accounts={accounts}
                feed={publishingFeed(accounts, posts, {})}
                handoff={
                    mode === 'plan'
                        ? {
                              provider: 'instagram',
                              postType: 'image',
                              caption: 'Iz planera',
                          }
                        : null
                }
                publishAction={async (_, data) => {
                    document.documentElement.dataset.post = JSON.stringify(
                        Object.fromEntries(data),
                    );
                    return data.get('body') === 'Greška'
                        ? { ok: false, message: 'Provjeri sadržaj.' }
                        : { ok: true, message: 'Objava je spremljena.' };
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
