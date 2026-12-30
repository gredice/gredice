import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { accountUsers, gardens } from '../schema';
import { storage } from '../storage';
import {
    AccountDeletionRequiresReviewError,
    assertAccountDeletionEligible,
} from './accountDeletionEligibility';
import { AccountNotFoundError } from './accountDeletionFenceRepo';
import { verifiedLoginEmail } from './userLoginEmail';

type DeletionBlock = {
    code: 'shared' | 'review' | 'unavailable' | 'changed';
    error: string;
};

export type AccountDeletionDetails = {
    accountId: string;
    userId: string;
    email: string;
    hasOtherAccounts: boolean;
    gardenNames: string[];
    gardenVersion: string;
    accountLabel: string;
};

// Only the server computes this snapshot. Include IDs to catch a replacement
// with the same name, and names so a rename also prompts a fresh review.
export function deletionGardenVersion(gardens: { id: number; name: string }[]) {
    return createHash('sha256')
        .update(JSON.stringify(gardens.map(({ id, name }) => [id, name])))
        .digest('hex');
}

// Admin requests select the sole member. Customer requests and emailed links
// must also match the expected user. Never expose the email in a link preview.
export async function getAccountDeletionDetails(
    accountId: string,
    expectedUserId?: string,
): Promise<AccountDeletionDetails | DeletionBlock | null> {
    const db = storage();
    const members = await db.query.accountUsers.findMany({
        columns: { userId: true },
        where: eq(accountUsers.accountId, accountId),
        limit: 2,
    });
    const member = members[0];
    if (!member) return null;
    if (members.length > 1) {
        return {
            code: 'shared',
            error: 'Na ovom je računu više korisnika. Za izlazak iz zajedničkog računa ili njegovo brisanje javi se podršci.',
        };
    }
    if (expectedUserId !== undefined && member.userId !== expectedUserId)
        return null;

    const user = await db.query.users.findFirst({
        columns: { userName: true, isTemporary: true },
        where: (users, { eq }) => eq(users.id, member.userId),
        with: {
            accounts: { columns: { accountId: true } },
            usersLogins: {
                columns: { loginType: true, loginId: true, loginData: true },
            },
        },
    });
    if (!user?.accounts.some((m) => m.accountId === accountId)) return null;
    const email = user.userName.trim();
    const verified = user.usersLogins.some(
        (login) => verifiedLoginEmail(login) === email.toLowerCase(),
    );
    if (user.isTemporary || !verified) {
        const googleLogin =
            !user.isTemporary &&
            user.usersLogins.some((login) => login.loginType === 'google');
        return {
            code: 'unavailable',
            error: googleLogin
                ? 'Za potvrdu email adrese ponovno se prijavi putem Googlea. Ako i dalje ne možeš zatražiti brisanje, javi se podršci.'
                : 'Za brisanje računa potrebna je potvrđena email adresa. Ako je ne možeš potvrditi, javi se podršci.',
        };
    }
    try {
        await assertAccountDeletionEligible(accountId);
    } catch (error) {
        if (error instanceof AccountNotFoundError) return null;
        if (error instanceof AccountDeletionRequiresReviewError) {
            return { code: 'review', error: error.message };
        }
        throw error;
    }
    const activeGardens = await db.query.gardens.findMany({
        columns: { id: true, name: true },
        where: and(
            eq(gardens.accountId, accountId),
            eq(gardens.isDeleted, false),
        ),
        orderBy: (gardens, { asc }) => asc(gardens.id),
    });
    return {
        userId: member.userId,
        accountId,
        email,
        hasOtherAccounts: user.accounts.some((m) => m.accountId !== accountId),
        accountLabel: `#${accountId.slice(0, 8)}`,
        gardenVersion: deletionGardenVersion(activeGardens),
        gardenNames: activeGardens.map((garden) => garden.name),
    };
}
