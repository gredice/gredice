import { and, eq, inArray, like, or, sql } from 'drizzle-orm';
import { emailMessages, userLogins } from '../schema';
import type { AccountDeletionFenceTransaction } from './accountDeletionFenceRepo';
import { verifiedLoginEmail } from './userLoginEmail';

export async function deleteAccountEmailLogs(
    db: AccountDeletionFenceTransaction,
    {
        accountId,
        userId,
        deletingUser,
    }: {
        accountId: string;
        userId: string;
        deletingUser: boolean;
    },
) {
    const logins = deletingUser
        ? await db.query.userLogins.findMany({
              columns: { loginId: true, loginType: true, loginData: true },
              where: eq(userLogins.userId, userId),
          })
        : [];
    const addresses = logins
        .map(verifiedLoginEmail)
        .filter((email) => email !== undefined);
    const { metadata, recipients } = emailMessages;
    const untaggedMail = addresses.length
        ? and(
              sql`${metadata}->>'userId' is null`,
              sql`${recipients}->'to'->1 is null`,
              sql`${recipients}->'cc'->0 is null`,
              sql`${recipients}->'bcc'->0 is null`,
              inArray(
                  sql`lower(trim(${recipients}->'to'->0->>'address'))`,
                  addresses,
              ),
          )
        : undefined;

    // Commerce and checkout logs are durable payment evidence. Only remove
    // account and notification mail, preserving other memberships and outboxes.
    await db
        .delete(emailMessages)
        .where(
            and(
                eq(emailMessages.provider, 'acs'),
                or(
                    inArray(emailMessages.messageType, [
                        'account',
                        'notifications',
                    ]),
                    and(
                        sql`${emailMessages.messageType} is null`,
                        like(emailMessages.templateName, 'account-%'),
                    ),
                ),
                sql`${metadata}->>'outboxKind' is null`,
                or(
                    sql`${metadata}->>'accountId' = ${accountId}`,
                    deletingUser
                        ? and(
                              sql`${metadata}->>'accountId' is null`,
                              or(
                                  sql`${metadata}->>'userId' = ${userId}`,
                                  untaggedMail,
                              ),
                          )
                        : undefined,
                ),
            ),
        );
}
