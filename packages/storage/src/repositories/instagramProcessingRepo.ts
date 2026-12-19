import 'server-only';

import { and, asc, eq, isNull, lte, sql } from 'drizzle-orm';
import { instagramCheckDelay } from '../instagramProcessing';
import { socialPosts } from '../schema/socialPostsSchema';
import { storage } from '../storage';

function eligible() {
    return and(
        eq(socialPosts.provider, 'instagram'),
        eq(socialPosts.status, 'submitting'),
        isNull(socialPosts.providerSubmissionId),
        isNull(socialPosts.providerPermalink),
        isNull(socialPosts.submittedAt),
        isNull(socialPosts.publishedAt),
        isNull(socialPosts.canceledAt),
        sql`${socialPosts.providerMetadata}->'instagramProcessing' is not null`,
        sql`${socialPosts.providerMetadata}->'via' is null`,
    );
}

export async function nextInstagramProcessingAt() {
    const [post] = await storage()
        .select({ updatedAt: socialPosts.updatedAt })
        .from(socialPosts)
        .where(eligible())
        .orderBy(asc(socialPosts.updatedAt))
        .limit(1);
    return post
        ? new Date(post.updatedAt.getTime() + instagramCheckDelay)
        : null;
}

function due(now: Date) {
    return and(
        eligible(),
        lte(
            socialPosts.updatedAt,
            new Date(now.getTime() - instagramCheckDelay),
        ),
    );
}

export async function listDueInstagramPosts(now = new Date()) {
    return storage()
        .select({ id: socialPosts.id, updatedAt: socialPosts.updatedAt })
        .from(socialPosts)
        .where(due(now))
        .orderBy(asc(socialPosts.updatedAt), asc(socialPosts.id))
        .limit(4);
}

// Renew the check deadline before I/O. A crashed check can resume. A crashed
// publish retains its separate 'publishing' marker and must never be replayed.
export async function claimInstagramProcessing(
    candidate: { id: number; updatedAt: Date },
    now = new Date(),
) {
    const [post] = await storage()
        .update(socialPosts)
        .set({ updatedAt: now })
        .where(
            and(
                eq(socialPosts.id, candidate.id),
                eq(socialPosts.updatedAt, candidate.updatedAt),
                due(now),
            ),
        )
        .returning();
    return post ?? null;
}
