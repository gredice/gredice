import 'server-only';

import { and, asc, desc, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import { storage } from '..';
import { signalDueWork } from '../dueWork';
import {
    instagramCheckDelay,
    instagramProcessing,
} from '../instagramProcessing';
import {
    type SelectSocialPost,
    type SocialPostStatus,
    type SocialPostType,
    type SocialProvider,
    socialPosts,
} from '../schema';
import { socialConfirmation } from '../socialConfirmation';

type JsonObject = Record<string, unknown>;

export type SocialPostMediaUrl = {
    url: string;
    type?: 'image' | 'video';
    alt?: string | null;
};

export type CreateSocialPostInput = {
    provider: SocialProvider;
    providerAccountKey: string;
    destination: string;
    status?: SocialPostStatus;
    postType: SocialPostType;
    title?: string | null;
    body?: string | null;
    url?: string | null;
    mediaUrls?: SocialPostMediaUrl[] | null;
    scheduledAt?: Date | null;
    queuedAt?: Date | null;
    providerMetadata?: JsonObject | null;
};

export type UpdateSocialPostStatusInput = {
    id: number;
    status: SocialPostStatus;
    expectedStatus?: SocialPostStatus;
    expectedUpdatedAt?: Date;
    providerSubmissionId?: string | null;
    providerPermalink?: string | null;
    providerMetadata?: JsonObject | null;
    failureCode?: string | null;
    failureMessage?: string | null;
    failureMetadata?: JsonObject | null;
    scheduledAt?: Date | null;
};

export async function createSocialPost(
    input: CreateSocialPostInput,
): Promise<SelectSocialPost> {
    const [created] = await storage()
        .insert(socialPosts)
        .values({
            provider: input.provider,
            providerAccountKey: input.providerAccountKey,
            destination: input.destination,
            status: input.status,
            postType: input.postType,
            title: input.title ?? null,
            body: input.body ?? null,
            url: input.url ?? null,
            mediaUrls: input.mediaUrls ?? null,
            scheduledAt: input.scheduledAt ?? null,
            queuedAt:
                input.queuedAt ??
                (input.status === 'queued' ? new Date() : null),
            providerMetadata: input.providerMetadata ?? null,
        })
        .returning();

    if (!created) {
        throw new Error('Failed to create social post');
    }
    if (created.status === 'queued' || created.status === 'scheduled') {
        await signalDueWork(
            'social-publishing',
            created.status === 'queued'
                ? new Date()
                : (created.scheduledAt ?? new Date()),
        );
    }

    return created;
}

export async function updateSocialPostStatus(
    input: UpdateSocialPostStatusInput,
): Promise<SelectSocialPost | null> {
    // A same-millisecond transition must invalidate the previous claim too.
    const now = new Date(
        Math.max(Date.now(), (input.expectedUpdatedAt?.getTime() ?? 0) + 1),
    );

    const [updated] = await storage()
        .update(socialPosts)
        .set({
            status: input.status,
            providerSubmissionId: input.providerSubmissionId,
            providerPermalink: input.providerPermalink,
            providerMetadata: input.providerMetadata,
            failureCode: input.failureCode,
            failureMessage: input.failureMessage,
            failureMetadata: input.failureMetadata,
            scheduledAt: input.scheduledAt,
            queuedAt: input.status === 'queued' ? now : undefined,
            submittedAt:
                input.status === 'submitted' || input.status === 'published'
                    ? now
                    : undefined,
            publishedAt: input.status === 'published' ? now : undefined,
            canceledAt: input.status === 'canceled' ? now : undefined,
            updatedAt: now,
        })
        .where(
            and(
                eq(socialPosts.id, input.id),
                input.expectedStatus
                    ? eq(socialPosts.status, input.expectedStatus)
                    : undefined,
                input.expectedUpdatedAt
                    ? eq(socialPosts.updatedAt, input.expectedUpdatedAt)
                    : undefined,
            ),
        )
        .returning();

    if (
        updated &&
        (updated.status === 'queued' || updated.status === 'scheduled')
    ) {
        await signalDueWork(
            'social-publishing',
            updated.status === 'queued' ? now : (updated.scheduledAt ?? now),
        );
    }
    if (updated && instagramProcessing(updated)) {
        await signalDueWork(
            'instagram-processing',
            new Date(now.getTime() + instagramCheckDelay),
        );
    }
    const check = updated && socialConfirmation(updated, now.getTime());
    if (check)
        await signalDueWork('social-confirmation', new Date(check.nextAt));
    return updated ?? null;
}

export async function getSocialPostById(
    id: number,
): Promise<SelectSocialPost | null> {
    const [post] = await storage()
        .select()
        .from(socialPosts)
        .where(eq(socialPosts.id, id))
        .limit(1);

    return post ?? null;
}

export async function listSocialPosts(filters?: {
    ids?: number[];
    provider?: SocialProvider;
    status?: SocialPostStatus;
}): Promise<SelectSocialPost[]> {
    const whereClause = and(
        filters?.ids ? inArray(socialPosts.id, filters.ids) : undefined,
        filters?.provider
            ? eq(socialPosts.provider, filters.provider)
            : undefined,
        filters?.status ? eq(socialPosts.status, filters.status) : undefined,
    );

    return storage()
        .select()
        .from(socialPosts)
        .where(whereClause)
        .orderBy(desc(socialPosts.createdAt));
}

// Retry the exact failure the admin saw. A stale click must not retry a later
// failure, even if it has the same code. Keep the saved placement and media.
export async function requeueFailedSocialPost(input: {
    id: number;
    updatedAt: Date;
    failureCode: string;
}) {
    const now = new Date();
    const [post] = await storage()
        .update(socialPosts)
        .set({
            status: 'queued',
            queuedAt: now,
            updatedAt: now,
            scheduledAt: null,
            failureCode: null,
            failureMessage: null,
            failureMetadata: null,
        })
        .where(
            and(
                eq(socialPosts.id, input.id),
                eq(socialPosts.status, 'failed'),
                eq(socialPosts.updatedAt, input.updatedAt),
                eq(socialPosts.failureCode, input.failureCode),
                isNull(socialPosts.providerSubmissionId),
                isNull(socialPosts.providerPermalink),
                isNull(socialPosts.submittedAt),
                isNull(socialPosts.publishedAt),
                isNull(socialPosts.canceledAt),
            ),
        )
        .returning();
    if (post) await signalDueWork('social-publishing', now);
    return post ?? null;
}

function readySocialPost(now: Date) {
    return or(
        eq(socialPosts.status, 'queued'),
        and(
            eq(socialPosts.status, 'scheduled'),
            lte(socialPosts.scheduledAt, now),
        ),
    );
}

export async function listReadySocialPosts({
    now = new Date(),
    limit = 20,
}: {
    now?: Date;
    limit?: number;
} = {}): Promise<SelectSocialPost[]> {
    return storage()
        .select()
        .from(socialPosts)
        .where(readySocialPost(now))
        .orderBy(asc(socialPosts.scheduledAt), asc(socialPosts.queuedAt))
        .limit(limit);
}

// A list result can be stale by the time the worker reaches this post.
// Only the worker that receives a row back may contact the provider.
export async function claimSocialPost({
    id,
    source,
    now = new Date(),
}: {
    id: number;
    source: 'queue' | 'immediate';
    now?: Date;
}) {
    const [claimed] = await storage()
        .update(socialPosts)
        .set({ status: 'submitting', updatedAt: now })
        .where(
            and(
                eq(socialPosts.id, id),
                source === 'immediate'
                    ? eq(socialPosts.status, 'created')
                    : readySocialPost(now),
            ),
        )
        .returning();
    return claimed ?? null;
}

export async function changeSocialPostSchedule({
    id,
    scheduledAt,
}: {
    id: number;
    scheduledAt: Date | null;
}) {
    const now = new Date();
    if (scheduledAt !== null && !(scheduledAt > now)) return null;
    const [updated] = await storage()
        .update(socialPosts)
        .set({
            status: scheduledAt ? 'scheduled' : 'canceled',
            scheduledAt: scheduledAt ?? undefined,
            canceledAt: scheduledAt ? null : now,
            updatedAt: now,
        })
        .where(
            and(
                eq(socialPosts.id, id),
                inArray(socialPosts.status, ['queued', 'scheduled']),
            ),
        )
        .returning();
    if (updated && scheduledAt)
        await signalDueWork('social-publishing', scheduledAt);
    return updated ?? null;
}
