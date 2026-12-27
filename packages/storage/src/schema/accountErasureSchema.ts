import {
    index,
    integer,
    pgTable,
    text,
    timestamp,
    uuid,
} from 'drizzle-orm/pg-core';

// A short-lived outbox, never an audit log. Once submitted, only the provider
// identifier is needed. A completed erasure removes the entire row.
export const postHogErasures = pgTable(
    'posthog_erasures',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        distinctId: text('distinct_id').unique(),
        personId: uuid('person_id'),
        submittedAt: timestamp('submitted_at', { withTimezone: true }),
        attempts: integer('attempts').default(0).notNull(),
        claimId: uuid('claim_id'),
        dueAt: timestamp('due_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
        createdAt: timestamp('created_at', { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [index('posthog_erasures_due_idx').on(table.dueAt)],
);
