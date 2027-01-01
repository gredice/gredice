// Event Sourcing
// References:
//   - https://github.com/eugene-khyst/postgresql-event-sourcing
//
// Events --Stream--> Snapshot
// TODO: Snapshotting
//   - On every nth event make aggregate snapshot
// TODO: Generating Projection:
//   - Load last snapshot
//   - Load events after snapshot and replay them

import { sql } from 'drizzle-orm';
import {
    bigserial,
    index,
    integer,
    jsonb,
    pgTable,
    serial,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';

export const events = pgTable(
    'events',
    {
        id: serial('id').primaryKey(),
        type: text('type').notNull(),
        version: integer('version').notNull(),
        aggregateId: text('aggregate_id').notNull(),
        data: jsonb('data'),
        createdAt: timestamp('created_at').notNull().defaultNow(),
    },
    (table) => [
        index('events_e_type_idx').on(table.type),
        index('events_e_aggregate_id_idx').on(table.aggregateId),
        index('events_e_created_at_idx').on(table.createdAt),
        // Drizzle declares descending columns as NULLS LAST. ORDER BY ... DESC means
        // NULLS FIRST, and Postgres only uses the index for sorting if they match.
        index('events_aggregate_created_id_idx').on(
            table.aggregateId,
            table.createdAt.desc().nullsFirst(),
            table.id.desc().nullsFirst(),
        ),
        index('events_photo_analysis_account_created_idx')
            .on(sql`(${table.data}->>'accountId')`, table.createdAt)
            .where(
                sql`${table.type} in ('raisedBed.aiAnalysis', 'raisedBedField.aiAnalysis')`,
            ),
    ],
);

// Append-only invalidations. Only the publisher removes acknowledged rows.
export const liveDomainOutbox = pgTable(
    'live_domain_outbox',
    {
        id: bigserial('id', { mode: 'bigint' }).primaryKey(),
        dueAt: timestamp('due_at', { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [index('live_domain_outbox_due_idx').on(table.dueAt)],
);
