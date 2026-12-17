import 'server-only';

import {
    and,
    asc,
    eq,
    gt,
    inArray,
    isNotNull,
    isNull,
    lte,
    ne,
    or,
    sql,
} from 'drizzle-orm';
import {
    type SelectSocialPost,
    socialPosts,
} from '../schema/socialPostsSchema';
import {
    confirmationDelays,
    confirmationProviders,
    confirmationWindow,
    type SocialConfirmationResult,
    socialConfirmation,
} from '../socialConfirmation';
import { storage } from '../storage';

// Keep the recovery projection and the worker on exactly the same predicate.
// Never cast unvalidated JSON to a timestamp.
const nextAt = sql<number>`case
    when ${socialPosts.providerMetadata}->'confirmation' is null
        then extract(epoch from ${socialPosts.submittedAt}) * 1000 + ${confirmationDelays[0]}::bigint
    when jsonb_typeof(${socialPosts.providerMetadata} #> '{confirmation,nextAt}') = 'number'
        and jsonb_typeof(${socialPosts.providerMetadata} #> '{confirmation,attempts}') = 'number'
        and ${socialPosts.providerMetadata} #>> '{confirmation,attempts}' ~ ${`^(${confirmationDelays.map((_, index) => index).join('|')})$`}
        and ${socialPosts.providerMetadata} #>> '{confirmation,nextAt}' ~ '^[0-9]{13}$'
        then (${socialPosts.providerMetadata} #>> '{confirmation,nextAt}')::bigint
    end`;

function eligible(now: Date) {
    return and(
        eq(socialPosts.status, 'submitted'),
        inArray(socialPosts.provider, confirmationProviders),
        isNotNull(socialPosts.providerSubmissionId),
        ne(socialPosts.providerSubmissionId, ''),
        isNull(socialPosts.providerPermalink),
        isNull(socialPosts.publishedAt),
        isNull(socialPosts.canceledAt),
        gt(
            socialPosts.submittedAt,
            new Date(now.getTime() - confirmationWindow),
        ),
        sql`${nextAt} < extract(epoch from ${socialPosts.submittedAt}) * 1000 + ${confirmationWindow}::bigint`,
    );
}

export async function nextSocialConfirmationAt(now: Date) {
    const [row] = await storage()
        .select({ due: sql<string | null>`min(${nextAt})` })
        .from(socialPosts)
        .where(eligible(now));
    return row?.due == null ? null : new Date(Number(row.due));
}

export async function listDueSocialConfirmations(now = new Date()) {
    return storage()
        .select()
        .from(socialPosts)
        .where(and(eligible(now), lte(nextAt, now.getTime())))
        .orderBy(asc(nextAt), asc(socialPosts.id))
        .limit(12);
}

function sameSubmission(post: SelectSocialPost) {
    return and(
        eq(socialPosts.id, post.id),
        eq(socialPosts.status, 'submitted'),
        eq(socialPosts.providerSubmissionId, post.providerSubmissionId ?? ''),
        eq(socialPosts.updatedAt, post.updatedAt),
        isNull(socialPosts.publishedAt),
        isNull(socialPosts.canceledAt),
        isNull(socialPosts.providerPermalink),
    );
}

function metadata(post: SelectSocialPost) {
    return post.providerMetadata && typeof post.providerMetadata === 'object'
        ? post.providerMetadata
        : {};
}

// Take the attempt before I/O. A crashed worker costs one check and its
// claim expires. Neither a stale response nor a second worker can win.
export async function claimSocialConfirmation(
    post: SelectSocialPost,
    now = new Date(),
) {
    const check = socialConfirmation(post, now.getTime());
    if (
        !check ||
        check.attempts >= confirmationDelays.length ||
        check.nextAt > now.getTime()
    )
        return null;
    const attempts = check.attempts + 1;
    const [claimed] = await storage()
        .update(socialPosts)
        .set({
            updatedAt: now,
            providerMetadata: {
                ...metadata(post),
                confirmation: { attempts, nextAt: now.getTime() + 120_000 },
            },
        })
        .where(
            and(
                sameSubmission(post),
                eligible(now),
                lte(nextAt, now.getTime()),
            ),
        )
        .returning();
    return claimed ? { post: claimed, attempts } : null;
}

export async function finishSocialConfirmation(
    claim: { post: SelectSocialPost; attempts: number },
    result: SocialConfirmationResult,
    now = new Date(),
) {
    const { post, attempts } = claim;
    const delay = confirmationDelays[attempts];
    const expires = (post.submittedAt?.getTime() ?? 0) + confirmationWindow;
    const due =
        result.status === 'pending' && delay && now.getTime() + delay < expires
            ? now.getTime() + delay
            : null;
    const published = result.status === 'published';
    const failed = result.status === 'failed';
    const retireReceipt = failed && result.retryable;
    const [updated] = await storage()
        .update(socialPosts)
        .set({
            updatedAt: new Date(
                Math.max(now.getTime(), post.updatedAt.getTime() + 1),
            ),
            status: published ? 'published' : failed ? 'failed' : 'submitted',
            publishedAt: published ? (result.publishedAt ?? now) : undefined,
            providerPermalink: published ? result.permalink : undefined,
            providerMetadata: {
                ...metadata(post),
                confirmation: { attempts, nextAt: due },
            },
            // Only a definitive rejection can retire the receipt. Keep it with
            // the failure for diagnostics. An ambiguous check never reaches here.
            providerSubmissionId: retireReceipt ? null : undefined,
            submittedAt: retireReceipt ? null : undefined,
            failureCode: failed
                ? result.retryable
                    ? 'publication_failed'
                    : 'publication_rejected'
                : undefined,
            failureMessage: failed ? result.message : undefined,
            failureMetadata: failed
                ? {
                      rejectedSubmissionId: post.providerSubmissionId,
                      submittedAt: post.submittedAt,
                  }
                : undefined,
        })
        .where(sameSubmission(post))
        .returning();
    return updated ?? null;
}

// WhatsApp sends receipts instead of exposing a status lookup. A late
// delivery can supersede a failure, never the other way around.
export async function recordWhatsAppReceipt(receipt: {
    id: string;
    phoneNumberId: string;
    recipient: string;
    delivered: boolean;
    time: Date;
}) {
    const { delivered } = receipt;
    // The callback can beat the send response. Observe in-flight sends BEFORE
    // trying the update, so a commit between the two reads cannot lose a
    // receipt. Only the exact saved message can ever change status.
    const [inFlight] = await storage()
        .select({ id: socialPosts.id })
        .from(socialPosts)
        .where(
            and(
                eq(socialPosts.provider, 'whatsapp'),
                eq(socialPosts.destination, receipt.recipient),
                eq(socialPosts.status, 'submitting'),
                gt(socialPosts.updatedAt, new Date(Date.now() - 10 * 60_000)),
                lte(
                    socialPosts.updatedAt,
                    new Date(receipt.time.getTime() + 60_000),
                ),
            ),
        )
        .limit(1);
    const [post] = await storage()
        .update(socialPosts)
        .set({
            status: delivered ? 'published' : 'failed',
            updatedAt: new Date(),
            publishedAt: delivered ? receipt.time : null,
            failureCode: delivered ? null : 'publication_rejected',
            failureMessage: delivered
                ? null
                : 'WhatsApp nije dostavio poruku. Provjeri primatelja i pravila slanja.',
        })
        .where(
            and(
                eq(socialPosts.provider, 'whatsapp'),
                eq(socialPosts.providerSubmissionId, receipt.id),
                eq(socialPosts.destination, receipt.recipient),
                sql`${socialPosts.providerMetadata}->>'phoneNumberId' = ${receipt.phoneNumberId}`,
                isNull(socialPosts.canceledAt),
                isNull(socialPosts.publishedAt),
                delivered
                    ? or(
                          eq(socialPosts.status, 'submitted'),
                          and(
                              eq(socialPosts.status, 'failed'),
                              eq(
                                  socialPosts.failureCode,
                                  'publication_rejected',
                              ),
                          ),
                      )
                    : eq(socialPosts.status, 'submitted'),
            ),
        )
        .returning({ id: socialPosts.id });
    return post ? 'applied' : inFlight ? 'deferred' : 'ignored';
}
