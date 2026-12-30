import 'server-only';
import {
    randomBytes as cryptoRandomBytes,
    pbkdf2Sync,
    randomUUID,
} from 'node:crypto';
import { and, asc, desc, eq, gt, lt, ne, sql } from 'drizzle-orm';
import { createAccount, storage } from '..';
import {
    accountUsers,
    aiAccountLimitOverrides,
    aiChatConversations,
    aiChatToolCalls,
    aiUsageLedger,
    communityEditRequests,
    events,
    gardens,
    gardenVisitStates,
    notificationEmailLog,
    notifications,
    refreshTokens,
    type SelectGarden,
    type UpdateUserInfo,
    userFavorites,
    userLogins,
    users,
} from '../schema';
import { createEvent, knownEvents } from './eventsRepo';
import { createDefaultGardenForAccount } from './gardensRepo';
import { userAchievementExtras } from './userAchievementProgress';
import { randomUserDisplayName } from './userDisplayNames';
import { readVerifiedLoginData } from './userLoginEmail';

type StorageClient = ReturnType<typeof storage>;
type TransactionClient = Parameters<
    Parameters<StorageClient['transaction']>[0]
>[0];
type DatabaseClient = StorageClient | TransactionClient;

const temporaryAccountInactivityDays = 30;
const temporaryUserNameMaxAttempts = 12;
export const temporaryActivityTouchIntervalMs = 60 * 60 * 1000;

export interface OAuthUserData {
    email: string;
    emailVerified?: boolean;
    providerUserId: string;
    provider: 'google' | 'facebook';
}

export class UserDefaultGardenNotAccessibleError extends Error {
    override name = 'UserDefaultGardenNotAccessibleError';

    constructor(readonly gardenId: number) {
        super(
            `Garden ${gardenId.toString()} is not accessible to the user or is deleted`,
        );
    }
}

export class UserDefaultGardenSandboxError extends Error {
    override name = 'UserDefaultGardenSandboxError';

    constructor(readonly gardenId: number) {
        super(
            `Sandbox garden ${gardenId.toString()} cannot be used as the default garden`,
        );
    }
}

export function getUsers() {
    return storage().query.users.findMany({
        extras: userAchievementExtras,
        orderBy: desc(users.createdAt),
    });
}

export function getUser(userId: string) {
    return storage().query.users.findFirst({
        extras: userAchievementExtras,
        where: eq(users.id, userId),
        with: {
            accounts: {
                orderBy: [asc(accountUsers.createdAt), asc(accountUsers.id)],
                with: {
                    account: true,
                },
            },
        },
    });
}

export function getUsersWithBirthdayOn(month: number, day: number) {
    return storage().query.users.findMany({
        where: and(eq(users.birthdayMonth, month), eq(users.birthdayDay, day)),
        with: {
            accounts: {
                with: {
                    account: true,
                },
            },
        },
    });
}

export function updateUser(user: { id: string } & Partial<UpdateUserInfo>) {
    const { id, ...changes } = user;
    return storage()
        .update(users)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(users.id, id));
}

export async function getUserDefaultGarden(
    userId: string,
): Promise<SelectGarden | null> {
    const [result] = await storage()
        .select({ garden: gardens })
        .from(users)
        .innerJoin(gardens, eq(users.defaultGardenId, gardens.id))
        .innerJoin(
            accountUsers,
            and(
                eq(accountUsers.userId, users.id),
                eq(accountUsers.accountId, gardens.accountId),
            ),
        )
        .where(
            and(
                eq(users.id, userId),
                eq(gardens.isDeleted, false),
                eq(gardens.isSandbox, false),
            ),
        )
        .limit(1);

    return result?.garden ?? null;
}

export async function setUserDefaultGarden({
    gardenId,
    userId,
}: {
    gardenId: number;
    userId: string;
}): Promise<SelectGarden> {
    return storage().transaction(async (tx) => {
        const [result] = await tx
            .select({ garden: gardens })
            .from(gardens)
            .innerJoin(
                accountUsers,
                and(
                    eq(accountUsers.accountId, gardens.accountId),
                    eq(accountUsers.userId, userId),
                ),
            )
            .where(eq(gardens.id, gardenId))
            .limit(1);
        const garden = result?.garden;

        if (!garden || garden.isDeleted) {
            throw new UserDefaultGardenNotAccessibleError(gardenId);
        }
        if (garden.isSandbox) {
            throw new UserDefaultGardenSandboxError(gardenId);
        }

        const [updatedUser] = await tx
            .update(users)
            .set({ defaultGardenId: garden.id })
            .where(eq(users.id, userId))
            .returning({ id: users.id });
        if (!updatedUser) {
            throw new UserDefaultGardenNotAccessibleError(gardenId);
        }

        return garden;
    });
}

export function getUserWithLogins(userName: string) {
    return storage().query.users.findFirst({
        where: eq(users.userName, userName),
        with: {
            usersLogins: true,
        },
    });
}

export async function getUserLoginMethodsPage(
    userId: string,
    { afterId, limit }: { afterId?: number; limit: number },
) {
    const user = await storage().query.users.findFirst({
        columns: { id: true },
        where: eq(users.id, userId),
        with: {
            usersLogins: {
                columns: {
                    id: true,
                    loginType: true,
                    loginId: true,
                    lastLogin: true,
                },
                where:
                    afterId === undefined
                        ? undefined
                        : gt(userLogins.id, afterId),
                orderBy: asc(userLogins.id),
                limit: limit + 1,
            },
        },
    });
    return user?.usersLogins ?? null;
}

export async function getUserWithLoginsByLogin(
    loginType: string,
    loginId: string,
) {
    const login = await storage().query.userLogins.findFirst({
        where: and(
            eq(userLogins.loginType, loginType),
            eq(userLogins.loginId, loginId),
        ),
        with: {
            user: {
                with: {
                    usersLogins: true,
                },
            },
        },
    });

    return login?.user ?? null;
}

export function getLastUserLogin(userId: string) {
    return storage().query.userLogins.findFirst({
        where: eq(userLogins.userId, userId),
        orderBy: desc(userLogins.lastLogin),
    });
}

export function loginSuccessful(userLoginId: number) {
    return storage()
        .update(userLogins)
        .set({
            lastLogin: new Date(),
        })
        .where(eq(userLogins.id, userLoginId));
}

async function createUser(
    userName: string,
    displayName?: string,
    options?: {
        isTemporary?: boolean;
        lastActiveAt?: Date;
    },
) {
    await ensureUserNameIsUnique(userName);
    const createdUsers = await storage()
        .insert(users)
        .values({
            id: randomUUID(),
            userName,
            displayName: displayName ?? randomUserDisplayName(),
            role: 'user',
            isTemporary: options?.isTemporary ?? false,
            ...(options?.lastActiveAt
                ? { lastActiveAt: options.lastActiveAt }
                : {}),
        })
        .returning({ id: users.id });
    const userId = createdUsers[0].id;
    if (!userId) {
        throw new Error('Failed to create user');
    }
    await createEvent(knownEvents.users.createdV1(userId));
    return userId;
}

async function ensureUserNameIsUnique(
    userName: string,
    exceptUserId?: string,
    db: DatabaseClient = storage(),
) {
    const userNameExists = Boolean(
        await db.query.users.findFirst({
            where: exceptUserId
                ? and(eq(users.userName, userName), ne(users.id, exceptUserId))
                : eq(users.userName, userName),
        }),
    );
    if (userNameExists) {
        throw new Error('User with provided user name already exists');
    }
}

async function createUserAndAccount(
    userName: string,
    displayName?: string,
    timeZone?: string,
) {
    const userId = await createUser(userName, displayName);
    await ensureRegisteredUserAccount(userId, timeZone);

    return userId;
}

export async function ensureRegisteredUserAccount(
    userId: string,
    timeZone?: string,
) {
    return storage().transaction(async (db) => {
        const [user] = await db
            .select({ id: users.id, isTemporary: users.isTemporary })
            .from(users)
            .where(eq(users.id, userId))
            .for('update')
            .limit(1);
        if (!user || user.isTemporary) {
            throw new Error('Registered user not found');
        }

        const [existingAccount] = await db
            .select({ accountId: accountUsers.accountId })
            .from(accountUsers)
            .where(eq(accountUsers.userId, userId))
            .orderBy(asc(accountUsers.createdAt), asc(accountUsers.id))
            .limit(1);
        if (existingAccount) {
            return existingAccount.accountId;
        }

        const accountId = await createAccount(timeZone, db);
        await createDefaultGardenForAccount({ accountId }, db);
        await db.insert(accountUsers).values({ accountId, userId });
        await createEvent(
            knownEvents.accounts.assignedUserV1(accountId, { userId }),
            db,
        );

        return accountId;
    });
}

async function createUniqueTemporaryUserName() {
    for (let attempt = 0; attempt < temporaryUserNameMaxAttempts; attempt++) {
        const userName = randomUserDisplayName();
        const existing = await storage().query.users.findFirst({
            where: eq(users.userName, userName),
        });
        if (!existing) {
            return userName;
        }
    }

    return `Vrtni Majstor ${randomUUID().slice(0, 8)}`;
}

export async function createTemporaryUserAndAccount(timeZone?: string) {
    const now = new Date();
    const displayName = await createUniqueTemporaryUserName();
    const userId = await createUser(displayName, displayName, {
        isTemporary: true,
        lastActiveAt: now,
    });
    const accountId = await createAccount(timeZone);
    await createDefaultGardenForAccount({ accountId });

    await storage().insert(accountUsers).values({
        accountId,
        userId,
    });
    await createEvent(
        knownEvents.accounts.assignedUserV1(accountId, { userId }),
    );

    return {
        accountId,
        displayName,
        userId,
        userName: displayName,
    };
}

export async function touchTemporaryUserActivity(
    userId: string,
    options?: {
        force?: boolean;
        now?: Date;
    },
) {
    const now = options?.now ?? new Date();
    const threshold = new Date(
        now.getTime() - temporaryActivityTouchIntervalMs,
    );

    const [updated] = await storage()
        .update(users)
        .set({ lastActiveAt: now })
        .where(
            and(
                eq(users.id, userId),
                eq(users.isTemporary, true),
                ne(users.lastActiveAt, new Date(0)),
                options?.force ? sql`true` : lt(users.lastActiveAt, threshold),
            ),
        )
        .returning({ id: users.id });
    return Boolean(updated);
}

export async function retireTemporaryUserForCleanup(userId: string) {
    return storage().transaction(async (db) => {
        const [temporaryUser] = await db
            .select({
                isTemporary: users.isTemporary,
                lastActiveAt: users.lastActiveAt,
            })
            .from(users)
            .where(eq(users.id, userId))
            .for('update')
            .limit(1);
        if (
            !temporaryUser?.isTemporary ||
            temporaryUser.lastActiveAt.getTime() === 0
        ) {
            return false;
        }

        await deleteUserAuthenticationData(userId, db);
        await db
            .update(users)
            .set({ lastActiveAt: new Date(0) })
            .where(and(eq(users.id, userId), eq(users.isTemporary, true)));
        return true;
    });
}

export async function promoteTemporaryUser({
    userId,
    userName,
}: {
    userId: string;
    userName: string;
}) {
    await storage().transaction(async (db) => {
        const [user] = await db
            .select({
                displayName: users.displayName,
                isTemporary: users.isTemporary,
                lastActiveAt: users.lastActiveAt,
            })
            .from(users)
            .where(eq(users.id, userId))
            .for('update')
            .limit(1);
        if (!user?.isTemporary || user.lastActiveAt.getTime() === 0) {
            throw new Error('Temporary user not found');
        }

        await ensureUserNameIsUnique(userName, userId, db);
        await db
            .update(users)
            .set({
                userName,
                displayName: user.displayName ?? randomUserDisplayName(),
                isTemporary: false,
                lastActiveAt: new Date(),
            })
            .where(eq(users.id, userId));
        // Sandbox gardens are permanent economy-free play spaces. Promoting
        // their owner must not turn free sandbox mutations into real-garden
        // inventory or refundable value.
    });
}

export async function deleteUserAuthenticationData(
    userId: string,
    db: DatabaseClient = storage(),
) {
    await db.delete(refreshTokens).where(eq(refreshTokens.userId, userId));
    await db.delete(userLogins).where(eq(userLogins.userId, userId));
}

async function reassignTemporaryFavoritesToUser({
    targetUserId,
    temporaryUserId,
    db = storage(),
}: {
    targetUserId: string;
    temporaryUserId: string;
    db?: DatabaseClient;
}) {
    const temporaryFavorites = await db.query.userFavorites.findMany({
        where: eq(userFavorites.userId, temporaryUserId),
    });

    for (const favorite of temporaryFavorites) {
        const existingTargetFavorite = await db.query.userFavorites.findFirst({
            where: and(
                eq(userFavorites.userId, targetUserId),
                eq(userFavorites.entityType, favorite.entityType),
                eq(userFavorites.entityId, favorite.entityId),
            ),
        });

        if (existingTargetFavorite) {
            const updatedAt =
                existingTargetFavorite.updatedAt > favorite.updatedAt
                    ? existingTargetFavorite.updatedAt
                    : favorite.updatedAt;
            await db
                .update(userFavorites)
                .set({ updatedAt })
                .where(eq(userFavorites.id, existingTargetFavorite.id));
            await db
                .delete(userFavorites)
                .where(eq(userFavorites.id, favorite.id));
            continue;
        }

        await db
            .update(userFavorites)
            .set({ userId: targetUserId })
            .where(eq(userFavorites.id, favorite.id));
    }
}

export async function attachTemporaryAccountsToUser({
    targetUserId,
    temporaryUserId,
}: {
    targetUserId: string;
    temporaryUserId: string;
}) {
    if (targetUserId === temporaryUserId) {
        return { accountIds: [] };
    }

    return storage().transaction(async (db) => {
        const temporaryUser = await db.query.users.findFirst({
            where: eq(users.id, temporaryUserId),
            with: {
                accounts: true,
            },
        });
        if (!temporaryUser?.isTemporary) {
            return { accountIds: [] };
        }

        const targetUser = await db.query.users.findFirst({
            where: eq(users.id, targetUserId),
        });
        if (!targetUser) {
            throw new Error('Target user not found');
        }

        const attachedAccountIds: string[] = [];
        for (const accountUser of temporaryUser.accounts) {
            const existingTargetLink = await db.query.accountUsers.findFirst({
                where: and(
                    eq(accountUsers.accountId, accountUser.accountId),
                    eq(accountUsers.userId, targetUserId),
                ),
            });

            if (existingTargetLink) {
                await db
                    .delete(accountUsers)
                    .where(eq(accountUsers.id, accountUser.id));
            } else {
                await db
                    .update(accountUsers)
                    .set({ userId: targetUserId })
                    .where(eq(accountUsers.id, accountUser.id));
                await createEvent(
                    knownEvents.accounts.assignedUserV1(accountUser.accountId, {
                        userId: targetUserId,
                    }),
                    db,
                );
            }

            attachedAccountIds.push(accountUser.accountId);
        }

        await reassignTemporaryFavoritesToUser({
            targetUserId,
            temporaryUserId,
            db,
        });
        // Keep attached sandbox gardens sandboxed. Their contents were created
        // outside the real economy and may never be promoted into it.
        await db
            .update(aiChatConversations)
            .set({ userId: targetUserId })
            .where(eq(aiChatConversations.userId, temporaryUserId));
        await db
            .update(aiUsageLedger)
            .set({ userId: targetUserId })
            .where(eq(aiUsageLedger.userId, temporaryUserId));
        await db
            .update(aiChatToolCalls)
            .set({ approvedByUserId: targetUserId })
            .where(eq(aiChatToolCalls.approvedByUserId, temporaryUserId));
        await db
            .update(aiAccountLimitOverrides)
            .set({ updatedByUserId: targetUserId })
            .where(
                eq(aiAccountLimitOverrides.updatedByUserId, temporaryUserId),
            );
        await db
            .update(notifications)
            .set({ userId: targetUserId })
            .where(eq(notifications.userId, temporaryUserId));
        await db
            .update(notificationEmailLog)
            .set({ userId: targetUserId })
            .where(eq(notificationEmailLog.userId, temporaryUserId));
        await db
            .update(communityEditRequests)
            .set({ submitterUserId: targetUserId })
            .where(eq(communityEditRequests.submitterUserId, temporaryUserId));
        await db
            .update(communityEditRequests)
            .set({ reviewerUserId: targetUserId })
            .where(eq(communityEditRequests.reviewerUserId, temporaryUserId));
        await db
            .delete(gardenVisitStates)
            .where(eq(gardenVisitStates.userId, temporaryUserId));
        await db.delete(events).where(eq(events.aggregateId, temporaryUserId));
        await deleteUserAuthenticationData(temporaryUserId, db);
        await db.delete(users).where(eq(users.id, temporaryUserId));

        return { accountIds: attachedAccountIds };
    });
}

function passwordHash(password: string) {
    const salt = cryptoRandomBytes(128).toString('base64');
    return {
        salt,
        hash: pbkdf2Sync(password, salt, 10000, 512, 'sha512').toString('hex'),
    };
}

export async function createUserPasswordLogin(
    userId: string,
    userName: string,
    password: string,
) {
    const { salt, hash } = passwordHash(password);
    await storage()
        .insert(userLogins)
        .values({
            userId,
            loginType: 'password',
            loginId: userName,
            loginData: JSON.stringify({
                salt,
                password: hash,
                isVerified: false,
            }),
        });
}

export async function createOrUpdateUserPasswordLogin(
    userId: string,
    userName: string,
    password: string,
) {
    const { salt, hash } = passwordHash(password);
    const existingLogin = await storage().query.userLogins.findFirst({
        where: and(
            eq(userLogins.userId, userId),
            eq(userLogins.loginType, 'password'),
            eq(userLogins.loginId, userName),
        ),
    });
    let isVerified = false;
    if (existingLogin) {
        try {
            const existingLoginData: unknown = JSON.parse(
                existingLogin.loginData,
            );
            isVerified =
                typeof existingLoginData === 'object' &&
                existingLoginData !== null &&
                'isVerified' in existingLoginData &&
                existingLoginData.isVerified === true;
        } catch {
            isVerified = false;
        }
    }
    const loginData = JSON.stringify({
        salt,
        password: hash,
        isVerified,
    });

    if (existingLogin) {
        await storage()
            .update(userLogins)
            .set({ loginData })
            .where(eq(userLogins.id, existingLogin.id));
        return existingLogin.id;
    }

    const inserted = await storage()
        .insert(userLogins)
        .values({
            userId,
            loginType: 'password',
            loginId: userName,
            loginData,
        })
        .returning({ id: userLogins.id });

    return inserted[0].id;
}

/**
 * Creates a user with a password login
 * @param userName The user name
 * @param password The password
 * @returns The user id
 */
export async function createUserWithPassword(
    userName: string,
    password: string,
) {
    const userId = await createUserAndAccount(userName);
    await createUserPasswordLogin(userId, userName, password);
    return userId;
}

function verifiedOAuthEmail(data: OAuthUserData, userName: string) {
    if (data.emailVerified !== true || typeof data.email !== 'string') return;
    const email = data.email.trim().toLowerCase();
    return email === userName.trim().toLowerCase() ? email : undefined;
}

export async function createOrUpdateUserWithOauth(
    data: OAuthUserData,
    loggedInUserId?: string,
    timeZone?: string,
) {
    const loggedInUser = loggedInUserId ? await getUser(loggedInUserId) : null;
    const loggedInUserIsTemporary = Boolean(loggedInUser?.isTemporary);

    // Fast return if user has login provider with given loginId
    const existingLogin = await storage().query.userLogins.findFirst({
        where: and(
            eq(userLogins.loginType, data.provider),
            eq(userLogins.loginId, data.providerUserId),
        ),
        with: {
            user: true,
        },
    });
    if (existingLogin) {
        const switchingUser =
            loggedInUserId && loggedInUserId !== existingLogin.userId;
        if (switchingUser && !loggedInUserIsTemporary) {
            throw new Error('Provider not assigned to the user.');
        }

        // Older OAuth logins recorded only the provider subject. Refresh the
        // mailbox proof on login, including when a provider no longer verifies it.
        const loginData = readVerifiedLoginData(existingLogin.loginData);
        const verifiedEmail = verifiedOAuthEmail(
            data,
            existingLogin.user.userName,
        );
        if (loginData && loginData.verifiedEmail !== verifiedEmail) {
            await updateLoginData(existingLogin.id, {
                ...loginData,
                verifiedEmail,
            });
        }

        return {
            userId: existingLogin.userId,
            loginId: existingLogin.id,
            isNewUser: false,
            temporaryUserIdToRetire: switchingUser ? loggedInUserId : undefined,
        };
    }

    // If user with given email doesn't exist, create a new user
    let existingUser = await storage().query.users.findFirst({
        where: eq(users.userName, data.email),
        with: {
            usersLogins: true,
        },
    });
    let isNewUser = false;
    let temporaryUserIdToRetire: string | undefined;

    if (loggedInUserIsTemporary && loggedInUserId) {
        if (!existingUser) {
            await promoteTemporaryUser({
                userId: loggedInUserId,
                userName: data.email,
            });
            existingUser = await storage().query.users.findFirst({
                where: eq(users.id, loggedInUserId),
                with: {
                    usersLogins: true,
                },
            });
            isNewUser = true;
        } else if (existingUser.id !== loggedInUserId) {
            temporaryUserIdToRetire = loggedInUserId;
        }
    }

    if (!existingUser) {
        const createdUserId = await createUserAndAccount(
            data.email,
            undefined,
            timeZone,
        );
        existingUser = await storage().query.users.findFirst({
            where: eq(users.id, createdUserId),
            with: {
                usersLogins: true,
            },
        });
        isNewUser = true;
    }

    if (
        !existingUser || // If we failed to create the user by email or retreive existing one
        (!loggedInUserIsTemporary &&
            loggedInUserId &&
            loggedInUserId !== existingUser.id) || // If current user does not match the user
        (!loggedInUserIsTemporary &&
            loggedInUserId &&
            existingUser.usersLogins.length !== 0)
    ) {
        // If current user is logged in and it does not match the user or user already has logins
        throw new Error('Provider not assigned to the user.');
    }

    const loginId = (
        await storage()
            .insert(userLogins)
            .values({
                userId: existingUser.id,
                loginType: data.provider,
                loginId: data.providerUserId,
                loginData: JSON.stringify({
                    isVerified: true,
                    verifiedEmail: verifiedOAuthEmail(
                        data,
                        existingUser.userName,
                    ),
                }),
            })
            .returning({ id: userLogins.id })
    )[0].id;
    return {
        userId: existingUser.id,
        loginId,
        isNewUser,
        temporaryUserIdToRetire,
    };
}

export async function updateUserRole(userId: string, newRole: string) {
    await storage()
        .update(users)
        .set({ role: newRole })
        .where(eq(users.id, userId));
}

export async function incLoginFailedAttempts(loginId: number) {
    await storage()
        .update(userLogins)
        .set({
            failedAttempts: sql`${userLogins.failedAttempts} + 1`,
            lastFailedAttempt: new Date(),
        })
        .where(eq(userLogins.id, loginId));
}

export async function blockLogin(loginId: number, blockedUntil: Date) {
    await storage()
        .update(userLogins)
        .set({
            blockedUntil,
        })
        .where(eq(userLogins.id, loginId));
}

export async function clearLoginFailedAttempts(loginId: number) {
    await storage()
        .update(userLogins)
        .set({
            failedAttempts: 0,
            lastFailedAttempt: null,
            blockedUntil: null,
        })
        .where(eq(userLogins.id, loginId));
}

// Only the request that flips the verified flag should send the welcome
// email. Re-read under lock so concurrent password changes are preserved.
export async function verifyPasswordLoginOnce(loginId: number, email: string) {
    return storage().transaction(async (db) => {
        const [login] = await db
            .select({ data: userLogins.loginData })
            .from(userLogins)
            .where(
                and(
                    eq(userLogins.id, loginId),
                    eq(userLogins.loginType, 'password'),
                    eq(userLogins.loginId, email),
                ),
            )
            .for('update');
        if (!login) return 'missing';
        const data: unknown = JSON.parse(login.data);
        if (!data || typeof data !== 'object' || Array.isArray(data))
            return 'missing';
        if ('isVerified' in data && data.isVerified === true) return 'verified';
        await db
            .update(userLogins)
            .set({ loginData: JSON.stringify({ ...data, isVerified: true }) })
            .where(eq(userLogins.id, loginId));
        return 'first';
    });
}

export async function updateLoginData(
    loginId: number,
    data: Record<string, unknown>,
) {
    await storage()
        .update(userLogins)
        .set({
            loginData: JSON.stringify(data),
        })
        .where(eq(userLogins.id, loginId));
}

export async function changePassword(loginId: number, newPassword: string) {
    const { salt, hash } = passwordHash(newPassword);
    await updateLoginData(loginId, { salt, password: hash, isVerified: true });
}

export async function cleanupInactiveTemporaryAccounts(options?: {
    batchSize?: number;
    inactiveDays?: number;
    now?: Date;
}) {
    const batchSize = Math.max(1, Math.floor(options?.batchSize ?? 50));
    const inactiveDays =
        options?.inactiveDays ?? temporaryAccountInactivityDays;
    const now = options?.now ?? new Date();
    const cutoff = new Date(now.getTime() - inactiveDays * 24 * 60 * 60 * 1000);
    const candidates = await storage().query.users.findMany({
        columns: { id: true },
        where: and(eq(users.isTemporary, true), lt(users.lastActiveAt, cutoff)),
        with: { accounts: { columns: { accountId: true } } },
        limit: batchSize,
    });

    let deletedUsers = 0;
    let deletedAccounts = 0;
    const failedUserIds: string[] = [];
    const { deleteInactiveTemporaryAccount } = await import(
        './accountDeletionRepo'
    );

    for (const candidate of candidates) {
        try {
            // An unassigned user still needs the locked activity check, and
            // credentials must roll back if a dependency prevents deletion.
            const memberships = candidate.accounts.length
                ? candidate.accounts
                : [undefined];
            for (const membership of memberships) {
                const outcome = await deleteInactiveTemporaryAccount(
                    candidate.id,
                    cutoff,
                    membership?.accountId,
                );
                if (!outcome) continue;
                if (membership) deletedAccounts++;
                if (outcome.deletedUser) {
                    deletedUsers++;
                    break;
                }
            }
        } catch (error) {
            console.error('Failed to clean up temporary user', {
                error: error instanceof Error ? error.name : 'Unknown error',
                userId: candidate.id,
            });
            failedUserIds.push(candidate.id);
        }
    }

    return {
        checkedUsers: candidates.length,
        cutoff,
        deletedAccounts,
        deletedUsers,
        failedUserIds,
    };
}
