import { jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './usersSchema';

export const adminFilterViews = pgTable(
    'admin_filter_views',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        userId: text('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        path: text('path').notNull(),
        name: text('name').notNull(),
        values: jsonb('values').$type<Record<string, string>>().notNull(),
    },
    (table) => [
        uniqueIndex('admin_filter_views_owner_path_name').on(
            table.userId,
            table.path,
            table.name,
        ),
    ],
);
