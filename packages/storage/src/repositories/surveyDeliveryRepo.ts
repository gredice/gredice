import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { advent2026SurveyKey } from '../adventPhysicalGiftSurveyContract';
import {
    accountUsers,
    type SelectSurveySendDelivery,
    surveyAssignments,
    surveySendDeliveries,
    surveySends,
    surveys,
    users,
} from '../schema';
import { storage } from '../storage';
import type { AccountDeletionFenceTransaction } from './accountDeletionFenceRepo';
import type { SurveyRecipient } from './surveysRepo';

export async function searchSurveyMembers(query: string) {
    const term = query.trim();
    if (term.length < 2) return [];
    const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
    return storage()
        .select({
            accountId: accountUsers.accountId,
            userId: users.id,
            displayName: users.displayName,
            userName: users.userName,
        })
        .from(accountUsers)
        .innerJoin(users, eq(users.id, accountUsers.userId))
        .where(
            or(
                ilike(users.userName, pattern),
                ilike(users.displayName, pattern),
                ilike(users.id, pattern),
                ilike(accountUsers.accountId, pattern),
            ),
        )
        .orderBy(asc(users.userName), asc(accountUsers.accountId))
        .limit(12);
}

export async function surveyDestinations(
    recipients: SurveyRecipient[],
    db:
        | ReturnType<typeof storage>
        | AccountDeletionFenceTransaction = storage(),
) {
    if (!recipients.length) return [];
    const members = await db
        .select({
            accountId: accountUsers.accountId,
            userId: users.id,
            email: users.userName,
        })
        .from(accountUsers)
        .innerJoin(users, eq(users.id, accountUsers.userId))
        .where(
            inArray(accountUsers.accountId, [
                ...new Set(recipients.map((r) => r.accountId)),
            ]),
        )
        .orderBy(asc(accountUsers.accountId), asc(users.id));
    const byAccount = Map.groupBy(members, (m) => m.accountId);
    return recipients
        .map((recipient) => {
            const selected = (byAccount.get(recipient.accountId) ?? []).filter(
                (m) =>
                    m.accountId === recipient.accountId &&
                    (!recipient.userId || m.userId === recipient.userId),
            );
            return {
                accountId: recipient.accountId,
                userId: recipient.userId ?? null,
                members: selected.map((m) => m.userId),
                emails: [
                    ...new Set(
                        selected
                            .map((m) => m.email?.trim().toLowerCase())
                            .filter((e): e is string => Boolean(e)),
                    ),
                ],
            };
        })
        .sort(
            (a, b) =>
                a.accountId.localeCompare(b.accountId) ||
                (a.userId ?? '').localeCompare(b.userId ?? ''),
        );
}

// Use the same eligibility rules for send history, selection and the final locked claim.
function openDelivery() {
    return sql`exists(select 1 from ${surveyAssignments} a where a.id=${surveySendDeliveries.assignmentId}
 and a.status in ('pending','started') and (a.expires_at is null or a.expires_at>now())
 and exists(select 1 from ${accountUsers} m join ${users} u on u.id=m.user_id where m.account_id=a.account_id
 and (a.user_id is null or a.user_id=m.user_id) and (${surveySendDeliveries.channel}<>'email' or lower(trim(u.username))=lower(trim(${surveySendDeliveries.email})))))`;
}
function dueReminder() {
    return sql`${surveySendDeliveries.channel}='in_app' and ${surveySendDeliveries.status}='sent'
 and ${surveySendDeliveries.updatedAt}<now()-interval '24 hours'
 and not exists(select 1 from ${surveySendDeliveries} d where d.assignment_id=${surveySendDeliveries.assignmentId} and d.metadata->>'reminder'='true')`;
}

export async function getSurveyDispatchWork(
    surveyId: string,
    sendId: string,
    mode: 'retry' | 'reminder',
) {
    const send = await storage().query.surveySends.findFirst({
        where: and(
            eq(surveySends.surveyId, surveyId),
            eq(surveySends.id, sendId),
        ),
    });
    if (!send) return [];
    // Reminders are a separate, one-time in-app contact, never a new assignment.
    const rows = await storage()
        .select({
            assignmentId: surveyAssignments.id,
            channel: surveySendDeliveries.channel,
            email: surveySendDeliveries.email,
        })
        .from(surveySendDeliveries)
        .innerJoin(
            surveyAssignments,
            eq(surveyAssignments.id, surveySendDeliveries.assignmentId),
        )
        .where(
            and(
                eq(surveySendDeliveries.sendId, sendId),
                openDelivery(),
                mode === 'retry'
                    ? or(
                          eq(surveySendDeliveries.status, 'failed'),
                          and(
                              eq(surveySendDeliveries.status, 'queued'),
                              sql`${surveySendDeliveries.metadata}->>'ready'='true'`,
                          ),
                      )
                    : dueReminder(),
            ),
        )
        .orderBy(asc(surveySendDeliveries.updatedAt))
        .limit(100);
    return rows;
}

// The assignment lock serializes retries with initial sends and submissions.
// A queued row is safe to claim only before its ready marker has been consumed.
// Once claimed the outcome is unknown until finishSurveyDelivery confirms it.
export async function claimSurveyDelivery({
    assignmentId,
    channel,
    email,
    mode = 'initial',
}: {
    assignmentId: string;
    channel: SelectSurveySendDelivery['channel'];
    email?: string | null;
    mode?: 'initial' | 'retry' | 'reminder' | 'cron';
}) {
    return storage().transaction(async (tx) => {
        const [assignment] = await tx
            .select()
            .from(surveyAssignments)
            .where(eq(surveyAssignments.id, assignmentId))
            .for('update');
        if (
            !assignment?.sendId ||
            !assignment.accountId ||
            !['pending', 'started'].includes(assignment.status) ||
            (assignment.expiresAt && assignment.expiresAt <= new Date())
        )
            return null;
        const send = await tx.query.surveySends.findFirst({
            where: eq(surveySends.id, assignment.sendId),
        });
        const survey = await tx.query.surveys.findFirst({
            where: eq(surveys.id, assignment.surveyId),
        });
        if (
            !send ||
            send.status === 'canceled' ||
            survey?.status !== 'published' ||
            survey.metadata.paused === true ||
            !(channel === 'email'
                ? send.channelPolicy.email
                : send.channelPolicy.inApp)
        )
            return null;
        if (
            channel === 'email' &&
            (!email || survey.key === advent2026SurveyKey)
        )
            return null;
        const member = await tx
            .select({ id: users.id })
            .from(accountUsers)
            .innerJoin(users, eq(users.id, accountUsers.userId))
            .where(
                and(
                    eq(accountUsers.accountId, assignment.accountId),
                    assignment.userId
                        ? eq(accountUsers.userId, assignment.userId)
                        : undefined,
                    channel === 'email'
                        ? sql`lower(trim(${users.userName}))=${email?.trim().toLowerCase()}`
                        : undefined,
                ),
            )
            .limit(1);
        if (!member.length) return null;
        const prior = await tx
            .select()
            .from(surveySendDeliveries)
            .where(
                and(
                    eq(surveySendDeliveries.assignmentId, assignmentId),
                    eq(surveySendDeliveries.channel, channel),
                    channel === 'email'
                        ? sql`lower(trim(${surveySendDeliveries.email}))=${email?.trim().toLowerCase()}`
                        : undefined,
                ),
            )
            .orderBy(desc(surveySendDeliveries.createdAt));
        const previous = prior.find((d) => d.status !== 'skipped');
        if (
            previous?.status === 'queued' &&
            previous.metadata.ready === true &&
            mode !== 'reminder'
        ) {
            const [delivery] = await tx
                .update(surveySendDeliveries)
                .set({
                    metadata: { mode, reminder: false },
                    updatedAt: new Date(),
                })
                .where(eq(surveySendDeliveries.id, previous.id))
                .returning();
            return { delivery, assignment, survey, reminder: false };
        }
        if (mode === 'reminder') {
            if (
                channel !== 'in_app' ||
                previous?.status !== 'sent' ||
                previous.updatedAt.getTime() > Date.now() - 86400000 ||
                prior.some((d) => d.metadata.reminder)
            )
                return null;
        } else if (previous) {
            if (
                mode === 'initial' ||
                previous.status !== 'failed' ||
                prior.some(
                    (d) =>
                        d.status === 'queued' ||
                        (d.status === 'sent' &&
                            Boolean(d.metadata.reminder) ===
                                Boolean(previous.metadata.reminder)),
                )
            )
                return null;
            await tx
                .update(surveySendDeliveries)
                .set({ status: 'skipped' })
                .where(eq(surveySendDeliveries.id, previous.id));
        } else if (mode === 'retry') return null;
        const reminder =
            mode === 'reminder' || previous?.metadata.reminder === true;
        const [delivery] = await tx
            .insert(surveySendDeliveries)
            .values({
                id: randomUUID(),
                assignmentId,
                accountId: assignment.accountId,
                userId: assignment.userId,
                sendId: send.id,
                channel,
                email: channel === 'email' ? email : null,
                status: 'queued',
                metadata: { reminder, mode },
            })
            .returning();
        return { delivery, assignment, survey, reminder };
    });
}

export async function finishSurveyDelivery(
    id: string,
    status: 'sent' | 'failed',
    notificationId?: string | null,
) {
    await storage().transaction(async (tx) => {
        const [delivery] = await tx
            .update(surveySendDeliveries)
            .set({ status, notificationId, updatedAt: new Date() })
            .where(
                and(
                    eq(surveySendDeliveries.id, id),
                    eq(surveySendDeliveries.status, 'queued'),
                ),
            )
            .returning();
        if (!delivery) return;
        await tx
            .select({ id: surveySends.id })
            .from(surveySends)
            .where(eq(surveySends.id, delivery.sendId))
            .for('update');
        const [counts] = await tx
            .select({
                failed: sql<number>`count(*) filter(where status='failed')::int`,
                successful: sql<number>`count(*) filter(where status='sent')::int`,
            })
            .from(surveySendDeliveries)
            .where(eq(surveySendDeliveries.sendId, delivery.sendId));
        await tx
            .update(surveySends)
            .set({
                status: counts.successful ? 'sent' : 'failed',
                sentAt: counts.successful
                    ? sql`coalesce(${surveySends.sentAt},now())`
                    : null,
                failedCount: counts.failed,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(surveySends.id, delivery.sendId),
                    sql`${surveySends.status}<>'canceled'`,
                ),
            );
    });
}

export async function surveyDeliveryCounts(sendIds: string[]) {
    if (!sendIds.length) return [];
    return storage()
        .select({
            sendId: surveySendDeliveries.sendId,
            reminders: sql<number>`count(*) filter(where ${dueReminder()} and ${openDelivery()})::int`,
            retryable: sql<number>`count(*) filter(where status='failed' and ${openDelivery()})::int`,
            notifications: sql<number>`count(*) filter(where channel='in_app' and status='sent')::int`,
            emails: sql<number>`count(*) filter(where channel='email' and status='sent')::int`,
            failed: sql<number>`count(*) filter(where status='failed')::int`,
            ready: sql<number>`count(*) filter(where status='queued' and metadata->>'ready'='true' and ${openDelivery()})::int`,
            queued: sql<number>`count(*) filter(where status='queued' and coalesce(metadata->>'ready','false')<>'true')::int`,
            skipped: sql<number>`count(*) filter(where status='queued' and metadata->>'ready'='true' and not ${openDelivery()})::int`,
        })
        .from(surveySendDeliveries)
        .where(inArray(surveySendDeliveries.sendId, sendIds))
        .groupBy(surveySendDeliveries.sendId);
}
