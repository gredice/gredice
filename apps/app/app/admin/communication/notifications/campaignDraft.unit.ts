import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type {
    CreateNotificationCampaignInput,
    InsertNotification,
    SelectNotificationCampaign,
} from '@gredice/storage';
import { initialDraft, parseCampaignDraft } from './campaignDraft.ts';

const admin = { userId: 'signed-in-admin', accountId: 'current-account' };
const draft = {
    ...initialDraft,
    name: 'Vrtovi',
    header: '  Obavijest za vrtlare  ',
    content: 'Vrijeme je za sadnju!',
    linkUrl: '/vrt',
    imageUrl:
        'https://myegtvromcktt2y7.public.blob.vercel-storage.com/garden.jpg',
    actionLabel: 'Otvori',
    actionUrl: '/vrt/1',
    push: true,
    email: true,
};
const campaigns = new Map<
    string,
    CreateNotificationCampaignInput & {
        id: string;
        status: SelectNotificationCampaign['status'];
        createdAt: Date;
    }
>();
const tests: InsertNotification[] = [];
const queued: string[] = [];
mock.module('../../../../lib/auth/auth.ts', {
    namedExports: {
        auth: async (roles: string[]) => {
            assert.deepEqual(roles, ['admin']);
            return admin;
        },
    },
});
mock.module('@gredice/storage', {
    namedExports: {
        createNotification: async (
            message: InsertNotification,
            options: unknown,
        ) => {
            assert.deepEqual(options, { routeDelivery: false });
            tests.push(message);
        },
        createNotificationCampaign: async (
            input: CreateNotificationCampaignInput,
        ) => {
            const id = String(campaigns.size + 1);
            campaigns.set(id, {
                ...input,
                id,
                status: 'draft',
                createdAt: new Date(),
            });
            return id;
        },
        getNotificationCampaign: async (id: string) => campaigns.get(id),
        previewNotificationCampaignAudience: async (audience: unknown) => {
            assert.deepEqual(audience, { type: 'all' });
            return { targetCount: 8, userCount: 6, accountCount: 5 };
        },
        enqueueNotificationCampaign: async ({
            id,
            requestedByUserId,
            draftOnly,
        }: {
            id: string;
            requestedByUserId: string;
            draftOnly: boolean;
        }) => {
            assert.equal(requestedByUserId, admin.userId);
            assert.equal(draftOnly, true);
            const saved = campaigns.get(id);
            assert.ok(saved);
            queued.push(id);
            saved.status = saved.scheduledAt ? 'scheduled' : 'queued';
            return saved;
        },
        cancelNotificationCampaign: async ({
            id,
            cancelledByUserId,
        }: {
            id: string;
            cancelledByUserId: string;
        }) => {
            assert.equal(cancelledByUserId, admin.userId);
            const saved = campaigns.get(id);
            assert.ok(saved);
            saved.status = 'cancelled';
            return saved;
        },
    },
});

const {
    reviewCampaignAction,
    sendTestNotificationAction,
    campaignStatusAction,
} = await import('./actions.ts');

test('rejects invalid channel, media, link and scheduled-time combinations before saving', async () => {
    for (const invalid of [
        { ...initialDraft },
        { ...draft, push: false, email: false, inApp: false },
        { ...draft, imageUrl: 'https://example.com/image.jpg' },
        { ...draft, linkUrl: 'javascript:void(0)' },
        { ...draft, actionUrl: '' },
    ]) {
        assert.ok(parseCampaignDraft(invalid, null).error);
    }
    assert.ok((await reviewCampaignAction(draft, new Date(0))).error);
    assert.equal(campaigns.size, 0);
});

test('one draft drives the signed-in admin test and the saved review without queuing a campaign', async () => {
    await sendTestNotificationAction(draft);
    assert.equal(tests.length, 1);
    const [message] = tests;
    assert.equal(message.userId, admin.userId);
    assert.equal(message.accountId, admin.accountId);
    assert.equal(message.primaryChannel, 'in_app');
    const { campaign } = await reviewCampaignAction(draft, null);
    assert.ok(campaign);
    assert.equal(campaign.targetCount, 8);
    assert.equal(campaign.userCount, 6);
    assert.equal(campaign.status, 'draft');
    assert.deepEqual(campaign.draft, { ...draft, header: draft.header.trim() });
    for (const key of [
        'header',
        'content',
        'linkUrl',
        'imageUrl',
        'actionUrl',
        'actionLabel',
    ] as const) {
        assert.equal(message[key], campaign.draft[key]);
    }
    assert.deepEqual(queued, []);
});

test('queueing the same review twice keeps the returned schedule and cancellation state', async () => {
    const schedule = new Date(Date.now() + 3600000);
    const { campaign } = await reviewCampaignAction(draft, schedule);
    assert.ok(campaign);
    assert.deepEqual(campaign.scheduledAt, schedule);
    const { id } = campaign;
    assert.equal((await campaignStatusAction(id, 'queue')).status, 'scheduled');
    assert.equal((await campaignStatusAction(id, 'queue')).status, 'scheduled');
    assert.equal(
        (await campaignStatusAction(id, 'cancel')).status,
        'cancelled',
    );
    assert.equal((await campaignStatusAction(id, 'check')).status, 'cancelled');
    assert.equal((await campaignStatusAction(id, 'queue')).status, 'cancelled');
    assert.deepEqual(queued, [id]);
});

test('refuses another admin’s saved draft and an expired schedule', async () => {
    const { campaign } = await reviewCampaignAction(draft, null);
    assert.ok(campaign);
    const saved = campaigns.get(campaign.id);
    assert.ok(saved);
    saved.scheduledAt = new Date(0);
    assert.ok((await campaignStatusAction(saved.id, 'queue')).error);
    saved.createdByUserId = 'someone-else';
    assert.ok((await campaignStatusAction(saved.id, 'cancel')).error);
    assert.equal(saved.status, 'draft');
});

test('editing retires the saved version and prevents a stale review from queueing', async () => {
    const { campaign } = await reviewCampaignAction(draft, null);
    assert.ok(campaign);
    assert.equal(
        (await campaignStatusAction(campaign.id, 'edit')).status,
        'cancelled',
    );
    assert.equal(
        (await campaignStatusAction(campaign.id, 'queue')).status,
        'cancelled',
    );
    assert.ok(!queued.includes(campaign.id));
});
