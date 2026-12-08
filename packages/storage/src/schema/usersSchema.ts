import { relations, sql } from 'drizzle-orm';
import {
    type AnyPgColumn,
    boolean,
    index,
    integer,
    pgEnum,
    pgTable,
    serial,
    smallint,
    text,
    timestamp,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { farms } from './farmsSchema';
import { gardens, raisedBeds } from './gardenSchema';

export const accounts = pgTable('accounts', {
    id: text('id').primaryKey(),
    stripeCustomerId: text('stripe_customer_id'),
    addressStreet1: text('address_street1'),
    addressStreet2: text('address_street2'),
    addressCity: text('address_city'),
    addressZip: text('address_zip'),
    timeZone: text('time_zone').notNull().default('Europe/Paris'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at')
        .notNull()
        .$onUpdate(() => new Date()),
});

export const accountsRelations = relations(accounts, ({ many }) => ({
    accountUsers: many(accountUsers, {
        relationName: 'accountAccountUsers',
    }),
    raisedBeds: many(raisedBeds, {
        relationName: 'raisedBedsAccount',
    }),
    accountInvitations: many(accountInvitations, {
        relationName: 'accountInvitations',
    }),
}));

export const accountUsers = pgTable(
    'account_users',
    {
        id: serial('id').primaryKey(),
        accountId: text('account_id')
            .notNull()
            .references(() => accounts.id),
        userId: text('user_id')
            .notNull()
            .references(() => users.id),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        updatedAt: timestamp('updated_at')
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index('account_users_account_timeline_idx').on(
            table.accountId,
            table.createdAt,
            table.id,
        ),
        index('users_au_user_id_idx').on(table.userId),
    ],
);

export const accountUsersRelations = relations(accountUsers, ({ one }) => ({
    account: one(accounts, {
        fields: [accountUsers.accountId],
        references: [accounts.id],
        relationName: 'accountAccountUsers',
    }),
    user: one(users, {
        fields: [accountUsers.userId],
        references: [users.id],
        relationName: 'userAccountUsers',
    }),
}));

export const farmUsers = pgTable(
    'farm_users',
    {
        id: serial('id').primaryKey(),
        farmId: integer('farm_id')
            .notNull()
            .references(() => farms.id),
        userId: text('user_id')
            .notNull()
            .references(() => users.id),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        updatedAt: timestamp('updated_at')
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index('farm_users_farm_id_idx').on(table.farmId),
        index('farm_users_user_id_idx').on(table.userId),
        uniqueIndex('farm_users_farm_user_unique').on(
            table.farmId,
            table.userId,
        ),
    ],
);

export const farmUsersRelations = relations(farmUsers, ({ one }) => ({
    farm: one(farms, {
        fields: [farmUsers.farmId],
        references: [farms.id],
    }),
    user: one(users, {
        fields: [farmUsers.userId],
        references: [users.id],
    }),
}));

export const users = pgTable(
    'users',
    {
        id: text('id').primaryKey(),
        userName: text('username').notNull(),
        avatarUrl: text('avatar_url'),
        displayName: text('display_name'),
        role: text('role').notNull(),
        birthdayDay: smallint('birthday_day'),
        birthdayMonth: smallint('birthday_month'),
        birthdayYear: smallint('birthday_year'),
        birthdayLastUpdatedAt: timestamp('birthday_last_updated_at'),
        whatsNewLastSeenAt: timestamp('whats_new_last_seen_at'),
        whatsNewPopupDisabled: boolean('whats_new_popup_disabled')
            .notNull()
            .default(false),
        isTemporary: boolean('is_temporary').notNull().default(false),
        lastActiveAt: timestamp('last_active_at').notNull().defaultNow(),
        farmScheduleGroupedWateringEnabled: boolean(
            'farm_schedule_grouped_watering_enabled',
        )
            .notNull()
            .default(true),
        defaultGardenId: integer('default_garden_id').references(
            (): AnyPgColumn => gardens.id,
            { onDelete: 'set null' },
        ),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        updatedAt: timestamp('updated_at')
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index('users_u_username_idx').on(table.userName),
        index('users_temporary_last_active_idx').on(
            table.isTemporary,
            table.lastActiveAt,
        ),
        index('users_u_default_garden_id_idx').on(table.defaultGardenId),
    ],
);

export const usersRelations = relations(users, ({ many }) => ({
    usersLogins: many(userLogins, {
        relationName: 'usersLogins',
    }),
    accounts: many(accountUsers, {
        relationName: 'userAccountUsers',
    }),
    invitations: many(accountInvitations, {
        relationName: 'userInvitations',
    }),
}));

export type InsertUser = typeof users.$inferInsert;
export type UpdateUserInfo = Omit<
    typeof users.$inferInsert,
    | 'id'
    | 'createdAt'
    | 'updatedAt'
    | 'role'
    | 'isTemporary'
    | 'lastActiveAt'
    | 'defaultGardenId'
>;
export type SelectUser = typeof users.$inferSelect;

export const userLogins = pgTable(
    'user_logins',
    {
        id: serial('id').primaryKey(),
        userId: text('user_id')
            .notNull()
            .references(() => users.id),
        loginType: text('login_type').notNull(),
        loginId: text('login_id').notNull(),
        loginData: text('login_data').notNull(),
        lastLogin: timestamp('last_login'),
        failedAttempts: smallint('failed_attempts').notNull().default(0),
        lastFailedAttempt: timestamp('last_failed_attempt'),
        blockedUntil: timestamp('blocked_until'),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        updatedAt: timestamp('updated_at')
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index('users_ul_user_id_idx').on(table.userId),
        index('users_ul_login_type_idx').on(table.loginType),
        index('users_ul_login_id_idx').on(table.loginId),
    ],
);

export const userLoginsRelations = relations(userLogins, ({ one }) => ({
    user: one(users, {
        fields: [userLogins.userId],
        references: [users.id],
        relationName: 'usersLogins',
    }),
}));

export type InsertUserLogin = typeof userLogins.$inferInsert;
export type SelectUserLogin = typeof userLogins.$inferSelect;

export const accountInvitationStatusEnum = pgEnum('account_invitation_status', [
    'pending',
    'accepted',
    'cancelled',
]);

export const accountInvitations = pgTable(
    'account_invitations',
    {
        id: serial('id').primaryKey(),
        accountId: text('account_id')
            .notNull()
            .references(() => accounts.id),
        email: text('email').notNull(),
        token: text('token').notNull(),
        status: accountInvitationStatusEnum('status')
            .notNull()
            .default('pending'),
        invitedByUserId: text('invited_by_user_id')
            .notNull()
            .references(() => users.id),
        expiresAt: timestamp('expires_at').notNull(),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        updatedAt: timestamp('updated_at')
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index('account_invitations_account_id_idx').on(table.accountId),
        index('account_invitations_email_idx').on(table.email),
        index('account_invitations_account_page_idx').on(
            table.accountId,
            table.status,
            table.id,
        ),
        index('account_invitations_email_page_idx').on(
            sql`lower(${table.email})`,
            table.status,
            table.id,
        ),
        index('account_invitations_token_idx').on(table.token),
    ],
);

export const accountInvitationsRelations = relations(
    accountInvitations,
    ({ one }) => ({
        account: one(accounts, {
            fields: [accountInvitations.accountId],
            references: [accounts.id],
            relationName: 'accountInvitations',
        }),
        invitedByUser: one(users, {
            fields: [accountInvitations.invitedByUserId],
            references: [users.id],
            relationName: 'userInvitations',
        }),
    }),
);

export type InsertAccountInvitation = typeof accountInvitations.$inferInsert;
export type SelectAccountInvitation = typeof accountInvitations.$inferSelect;
