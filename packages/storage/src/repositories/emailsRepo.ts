import 'server-only';

import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { storage } from '..';
import { signalDueWork } from '../dueWork';
import {
    type EmailLogAttachment,
    type EmailLogRecipients,
    type EmailStatus,
    emailMessages,
    type InsertEmailMessage,
    type SelectEmailMessage,
    users,
} from '../schema';
import { withAccountDeletionFenceTransaction } from './accountDeletionFenceRepo';

function stripUndefined<T extends Record<string, unknown>>(values: T) {
    return Object.fromEntries(
        Object.entries(values).filter(([, value]) => value !== undefined),
    ) as T;
}

export type CreateEmailMessageLog = {
    provider?: string;
    providerMessageId?: string | null;
    providerStatus?: string | null;
    fromAddress: string;
    subject: string;
    templateName?: string | null;
    messageType?: string | null;
    recipients: EmailLogRecipients;
    attachments?: EmailLogAttachment[];
    metadata?: Record<string, unknown>;
    htmlBody?: string | null;
    textBody?: string | null;
    status?: EmailStatus;
    queuedAt?: Date;
};

// Serialize the log insert with deletion only. Rendering and provider requests
// run outside the transaction. An address alone can belong to a new login.
async function insertEmailMessageLog(
    message: CreateEmailMessageLog,
    insert: (db: ReturnType<typeof storage>) => Promise<SelectEmailMessage[]>,
) {
    if (
        (message.provider ?? 'acs') === 'acs' &&
        message.messageType === 'account' &&
        message.metadata?.outboxKind == null
    ) {
        const { accountId, userId } = message.metadata ?? {};
        if (
            typeof accountId === 'string' &&
            (message.templateName === 'account-delete-confirmation' ||
                message.templateName === 'account-invitation')
        ) {
            return withAccountDeletionFenceTransaction(accountId, insert);
        }
        if (
            typeof userId === 'string' &&
            (message.templateName === 'account-email-verify' ||
                message.templateName === 'account-reset-password' ||
                message.templateName === 'account-welcome')
        ) {
            return storage().transaction(async (db) => {
                const [owner] = await db
                    .select({ id: users.id })
                    .from(users)
                    .where(eq(users.id, userId))
                    .for('key share');
                if (!owner) throw new Error('Email owner no longer exists.');
                return insert(db);
            });
        }
    }
    return insert(storage());
}

export async function createEmailMessageLog(
    message: CreateEmailMessageLog,
): Promise<SelectEmailMessage> {
    const [created] = await insertEmailMessageLog(message, (db) =>
        db
            .insert(emailMessages)
            .values({
                provider: message.provider ?? 'acs',
                providerMessageId: message.providerMessageId ?? null,
                providerStatus: message.providerStatus ?? null,
                fromAddress: message.fromAddress,
                subject: message.subject,
                templateName: message.templateName ?? null,
                messageType: message.messageType ?? null,
                recipients: message.recipients,
                attachments: message.attachments ?? [],
                metadata: message.metadata ?? {},
                htmlBody: message.htmlBody ?? null,
                textBody: message.textBody ?? null,
                status: message.status ?? 'queued',
                queuedAt: message.queuedAt ?? new Date(),
            })
            .returning(),
    );

    if (!created) {
        throw new Error('Failed to create email log entry');
    }

    await signalQueuedOutbox(created);
    return created;
}

export type UpdateEmailMessageLog = Partial<
    Omit<InsertEmailMessage, 'id' | 'fromAddress' | 'subject' | 'recipients'>
>;

export async function updateEmailMessageLog(
    id: number,
    update: UpdateEmailMessageLog,
): Promise<SelectEmailMessage | null> {
    const cleaned = stripUndefined({
        ...update,
        updatedAt: new Date(),
    });

    if (Object.keys(cleaned).length === 0) {
        const current = await getEmailMessage(id);
        return current ?? null;
    }

    const [updated] = await storage()
        .update(emailMessages)
        .set(cleaned)
        .where(eq(emailMessages.id, id))
        .returning();

    if (updated && update.status === 'queued')
        await signalQueuedOutbox(updated);
    return updated ?? null;
}

async function signalQueuedOutbox(message: SelectEmailMessage) {
    if (message.status !== 'queued') return;
    const kind = message.metadata.outboxKind;
    if (kind !== 'order_confirmation' && kind !== 'checkout_notification')
        return;
    const value = message.metadata.nextAttemptAt;
    const dueAt =
        typeof value === 'string' ? new Date(value) : message.queuedAt;
    await signalDueWork(
        kind === 'order_confirmation'
            ? 'order-confirmation-emails'
            : 'checkout-notifications',
        Number.isNaN(dueAt.getTime()) ? new Date() : dueAt,
    );
}

export const emailListViews = ['manual', 'issues', 'attachments'] as const;
export type EmailListView = (typeof emailListViews)[number] | '';

export function normalizeEmailSearch(query: string) {
    return query.replaceAll('\0', '').trim().slice(0, 120);
}

function emailSearchFilter(query: string) {
    const search = normalizeEmailSearch(query);
    if (!search) return;
    const pattern = `%${search.replace(/[\\_%]/g, '\\$&')}%`;
    // Match values only. Casting the entire JSON to text would also match
    // property names such as "address" and the reply-to address.
    return or(
        ilike(emailMessages.subject, pattern),
        ilike(emailMessages.fromAddress, pattern),
        sql`exists (
            select 1
            from jsonb_array_elements(
                coalesce(${emailMessages.recipients}->'to', '[]'::jsonb) ||
                coalesce(${emailMessages.recipients}->'cc', '[]'::jsonb) ||
                coalesce(${emailMessages.recipients}->'bcc', '[]'::jsonb)
            ) as recipient
            where recipient->>'address' ilike ${pattern}
               or recipient->>'displayName' ilike ${pattern}
        )`,
    );
}

const attachmentCount = sql<number>`jsonb_array_length(${emailMessages.attachments})`;

function emailViewFilter(view: EmailListView) {
    switch (view) {
        case 'manual':
            return eq(emailMessages.messageType, 'admin-manual');
        case 'issues':
            return inArray(emailMessages.status, ['failed', 'bounced']);
        case 'attachments':
            return sql`${attachmentCount} > 0`;
    }
}

export function getEmailMessages({
    limit = 100,
    offset = 0,
    status,
    q = '',
    view = '',
    beforeId,
    id,
}: {
    limit?: number;
    offset?: number;
    status?: EmailStatus | '';
    q?: string;
    view?: EmailListView | EmailListView[];
    beforeId?: number;
    id?: number;
} = {}) {
    return storage()
        .select({
            id: emailMessages.id,
            fromAddress: emailMessages.fromAddress,
            subject: emailMessages.subject,
            recipients: emailMessages.recipients,
            templateName: emailMessages.templateName,
            messageType: emailMessages.messageType,
            providerStatus: emailMessages.providerStatus,
            status: emailMessages.status,
            sentAt: emailMessages.sentAt,
            createdAt: emailMessages.createdAt,
            attachmentCount,
        })
        .from(emailMessages)
        .where(
            and(
                // The checkout outbox also stores non-email notifications here.
                eq(emailMessages.provider, 'acs'),
                status ? eq(emailMessages.status, status) : undefined,
                id === undefined ? undefined : eq(emailMessages.id, id),
                // Compare in PostgreSQL so the cursor keeps sub-millisecond precision.
                beforeId === undefined
                    ? undefined
                    : sql`(${emailMessages.createdAt}, ${emailMessages.id}) < (
                    select ${emailMessages.createdAt}, ${emailMessages.id}
                    from ${emailMessages}
                    where ${emailMessages.id} = ${beforeId} and ${emailMessages.provider} = 'acs'
                )`,
                ...(Array.isArray(view) ? view : [view]).map(emailViewFilter),
                emailSearchFilter(q),
            ),
        )
        .orderBy(desc(emailMessages.createdAt), desc(emailMessages.id))
        .limit(Math.max(0, Math.min(limit, 100)))
        .offset(offset);
}

export type EmailMessageSummary = Awaited<
    ReturnType<typeof getEmailMessages>
>[number];

export function getEmailMessage(
    id: number,
): Promise<SelectEmailMessage | undefined> {
    return storage().query.emailMessages.findFirst({
        where: eq(emailMessages.id, id),
    });
}

export async function getEmailMessageIdByProviderId(
    providerMessageId: string,
): Promise<number | undefined> {
    const message = await storage().query.emailMessages.findFirst({
        columns: { id: true },
        where: and(
            eq(emailMessages.provider, 'acs'),
            eq(emailMessages.providerMessageId, providerMessageId),
        ),
    });
    return message?.id;
}

export function getEmailMessageByProviderId(
    providerMessageId: string,
): Promise<SelectEmailMessage | undefined> {
    return storage().query.emailMessages.findFirst({
        where: eq(emailMessages.providerMessageId, providerMessageId),
    });
}

export function getEmailMessageByTemplateAndMetadata({
    metadataKey,
    metadataValue,
    statuses,
    templateName,
}: {
    metadataKey: string;
    metadataValue: string;
    statuses?: EmailStatus[];
    templateName: string;
}): Promise<SelectEmailMessage | undefined> {
    return storage().query.emailMessages.findFirst({
        where: and(
            eq(emailMessages.templateName, templateName),
            sql<boolean>`${emailMessages.metadata}->>${metadataKey} = ${metadataValue}`,
            statuses && statuses.length > 0
                ? inArray(emailMessages.status, statuses)
                : undefined,
        ),
        orderBy: desc(emailMessages.createdAt),
    });
}
